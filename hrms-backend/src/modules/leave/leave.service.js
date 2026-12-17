const LeaveType = require('../../models/LeaveType.model');
const LeaveRequest = require('../../models/LeaveRequest.model');
const Employee = require('../../models/Employee.model');
const Attendance = require('../../models/Attendance.model');
const { ApiError } = require('../../utils/ApiError');

function enumerateDates(startDate, endDate) {
  const dates = [];
  const cur = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime()) || cur > end) {
    return dates;
  }
  while (cur <= end && dates.length < 62) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

async function listLeaveTypes(workspaceId) {
  return LeaveType.find({ workspaceId }).sort({ name: 1 }).lean();
}

async function createLeaveType(workspaceId, payload) {
  const name = String(payload?.name || '').trim();
  const code = String(payload?.code || name.slice(0, 4)).trim().toUpperCase();
  if (!name || !code) throw new ApiError(400, 'Leave type name and code are required');

  const existing = await LeaveType.findOne({ workspaceId, code });
  if (existing) throw new ApiError(409, `Leave type code "${code}" already exists`);

  return LeaveType.create({
    workspaceId,
    name,
    code,
    annualQuota: Number(payload?.annualQuota ?? 12),
    isPaid: payload?.isPaid !== undefined ? Boolean(payload.isPaid) : true,
  });
}

async function listLeaveRequests(workspaceId, query = {}) {
  const filter = { workspaceId };
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.employeeId) filter.employeeId = query.employeeId;

  return LeaveRequest.find(filter)
    .populate('employeeId', 'employeeCode firstName lastName designation')
    .populate('leaveTypeId', 'name code isPaid')
    .sort({ createdAt: -1 })
    .lean();
}

async function createLeaveRequest(workspaceId, payload) {
  const { employeeId, leaveTypeId, startDate, endDate, reason } = payload || {};
  if (!employeeId || !leaveTypeId || !startDate || !endDate) {
    throw new ApiError(400, 'employeeId, leaveTypeId, startDate, and endDate are required');
  }

  const emp = await Employee.findOne({ _id: employeeId, workspaceId }).select('_id');
  if (!emp) throw new ApiError(404, 'Employee not found in this workspace');

  const dates = enumerateDates(startDate, endDate);
  if (dates.length === 0) throw new ApiError(400, 'Invalid date range');

  const days = payload.days ? Number(payload.days) : dates.length;

  const created = await LeaveRequest.create({
    workspaceId,
    employeeId,
    leaveTypeId,
    startDate,
    endDate,
    days,
    reason: String(reason || '').trim(),
  });

  return LeaveRequest.findById(created._id)
    .populate('employeeId', 'employeeCode firstName lastName designation')
    .populate('leaveTypeId', 'name code isPaid')
    .lean();
}

async function updateLeaveStatus(workspaceId, requestId, payload, user) {
  const { status, comment } = payload || {};
  if (!['approved', 'rejected', 'cancelled'].includes(status)) {
    throw new ApiError(400, 'Status must be approved, rejected, or cancelled');
  }

  const reqDoc = await LeaveRequest.findOne({ _id: requestId, workspaceId });
  if (!reqDoc) throw new ApiError(404, 'Leave request not found');

  reqDoc.status = status;
  reqDoc.reviewedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
    reviewedAt: new Date(),
    comment: String(comment || '').trim(),
  };
  await reqDoc.save();

  // If approved, automatically mark attendance days as on_leave
  if (status === 'approved') {
    const dates = enumerateDates(reqDoc.startDate, reqDoc.endDate);
    if (dates.length > 0) {
      const ops = dates.map((d) => ({
        updateOne: {
          filter: { workspaceId, employeeId: reqDoc.employeeId, date: d },
          update: {
            $set: {
              status: 'on_leave',
              remarks: 'Approved Leave',
              source: 'manual',
              markedBy: {
                userId: String(user?._id || user?.id || ''),
                name: user?.name || '',
              },
            },
          },
          upsert: true,
        },
      }));
      await Attendance.bulkWrite(ops);
    }
  }

  return LeaveRequest.findById(reqDoc._id)
    .populate('employeeId', 'employeeCode firstName lastName designation')
    .populate('leaveTypeId', 'name code isPaid')
    .lean();
}

module.exports = {
  listLeaveTypes,
  createLeaveType,
  listLeaveRequests,
  createLeaveRequest,
  updateLeaveStatus,
};
