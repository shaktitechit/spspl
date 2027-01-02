const Workspace = require('../../models/Workspace.model');
const WorkspaceMember = require('../../models/WorkspaceMember.model');
const Employee = require('../../models/Employee.model');
const Attendance = require('../../models/Attendance.model');
const Shift = require('../../models/Shift.model');
const LeaveType = require('../../models/LeaveType.model');
const LeaveRequest = require('../../models/LeaveRequest.model');
const Department = require('../../models/Department.model');
const { ApiError } = require('../../utils/ApiError');
const { getTodayInTimezone } = require('../../utils/dateTimezone');
const { isHrmsAdmin } = require('../auth/auth.constants');

function todayIsoDate() {
  return getTodayInTimezone('Asia/Kolkata');
}

async function listWorkspaces(user, { includeArchived = false } = {}) {
  const filter = includeArchived ? {} : { status: 'active' };
  const userId = String(user?._id || user?.id || '');

  if (!isHrmsAdmin(user)) {
    const memberships = await WorkspaceMember.find({ userId, isActive: true }).select('workspaceId');
    const wsIds = memberships.map((m) => m.workspaceId);
    filter._id = { $in: wsIds };
  }

  const workspaces = await Workspace.find(filter).sort({ createdAt: -1 }).lean();
  if (workspaces.length === 0) return [];

  const wsIds = workspaces.map((w) => w._id);
  const today = todayIsoDate();

  const [empCounts, todayAttendanceCounts] = await Promise.all([
    Employee.aggregate([
      { $match: { workspaceId: { $in: wsIds }, status: 'active' } },
      { $group: { _id: '$workspaceId', count: { $sum: 1 } } },
    ]),
    Attendance.aggregate([
      {
        $match: {
          workspaceId: { $in: wsIds },
          date: today,
          status: { $in: ['present', 'late', 'half_day'] },
        },
      },
      { $group: { _id: '$workspaceId', count: { $sum: 1 } } },
    ]),
  ]);

  const empMap = new Map(empCounts.map((r) => [String(r._id), r.count]));
  const attMap = new Map(todayAttendanceCounts.map((r) => [String(r._id), r.count]));

  return workspaces.map((w) => ({
    ...w,
    stats: {
      activeEmployees: empMap.get(String(w._id)) || 0,
      presentToday: attMap.get(String(w._id)) || 0,
    },
  }));
}

async function createWorkspace(payload, user) {
  const name = String(payload?.name || '').trim();
  if (!name) throw new ApiError(400, 'Workspace name is required');

  const rawCode = String(payload?.code || name)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 32);

  if (!rawCode) throw new ApiError(400, 'Valid workspace code is required');

  const existing = await Workspace.findOne({ code: rawCode });
  if (existing) {
    throw new ApiError(409, `Workspace with code "${rawCode}" already exists`);
  }

  const userId = String(user?._id || user?.id || '');
  const workspace = await Workspace.create({
    name,
    code: rawCode,
    description: String(payload?.description || '').trim(),
    location: String(payload?.location || '').trim(),
    timezone: String(payload?.timezone || 'Asia/Kolkata').trim(),
    currency: String(payload?.currency || 'INR').trim().toUpperCase(),
    settings: payload?.settings || {},
    organizationProfile: payload?.organizationProfile || {},
    createdBy: {
      userId,
      name: user?.name || '',
      email: user?.email || '',
    },
  });

  // Seed owner membership, default shift, and default leave types
  await Promise.all([
    userId
      ? WorkspaceMember.create({
          workspaceId: workspace._id,
          userId,
          name: user?.name || '',
          email: user?.email || '',
          role: 'owner',
        })
      : Promise.resolve(),
    Shift.create({
      workspaceId: workspace._id,
      name: 'General Shift',
      startTime: workspace.settings?.defaultShiftStart || '09:30',
      endTime: workspace.settings?.defaultShiftEnd || '18:30',
      graceMinutes: workspace.settings?.graceMinutes ?? 15,
      isDefault: true,
    }),
    LeaveType.insertMany([
      { workspaceId: workspace._id, name: 'Casual Leave', code: 'CL', annualQuota: 12, isPaid: true },
      { workspaceId: workspace._id, name: 'Sick Leave', code: 'SL', annualQuota: 10, isPaid: true },
      { workspaceId: workspace._id, name: 'Unpaid Leave', code: 'LWP', annualQuota: 0, isPaid: false },
    ]),
  ]);

  return workspace;
}

async function updateWorkspace(workspace, payload) {
  const allowedFields = ['name', 'description', 'location', 'timezone', 'currency', 'status'];
  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      workspace[field] = payload[field];
    }
  }
  if (payload.settings && typeof payload.settings === 'object') {
    workspace.settings = {
      ...(workspace.settings?.toObject ? workspace.settings.toObject() : workspace.settings),
      ...payload.settings,
    };
  }
  if (payload.organizationProfile && typeof payload.organizationProfile === 'object') {
    const cur = workspace.organizationProfile?.toObject
      ? workspace.organizationProfile.toObject()
      : workspace.organizationProfile || {};
    workspace.organizationProfile = {
      ...cur,
      ...payload.organizationProfile,
      taxIds: { ...(cur.taxIds || {}), ...(payload.organizationProfile.taxIds || {}) },
      registeredAddress: {
        ...(cur.registeredAddress || {}),
        ...(payload.organizationProfile.registeredAddress || {}),
      },
      primaryContact: {
        ...(cur.primaryContact || {}),
        ...(payload.organizationProfile.primaryContact || {}),
      },
      signatory: { ...(cur.signatory || {}), ...(payload.organizationProfile.signatory || {}) },
    };
  }
  await workspace.save();
  return workspace;
}

async function getWorkspaceSummary(workspaceId) {
  const today = todayIsoDate();

  const [
    totalEmployees,
    activeEmployees,
    distinctDepts,
    todayAttendance,
    pendingLeaves,
  ] = await Promise.all([
    Employee.countDocuments({ workspaceId }),
    Employee.countDocuments({ workspaceId, status: 'active' }),
    Employee.distinct('department', { workspaceId, department: { $ne: '' } }),
    Attendance.find({ workspaceId, date: today }).select('status').lean(),
    LeaveRequest.countDocuments({ workspaceId, status: 'pending' }),
  ]);

  const departmentCount = distinctDepts.length;

  const breakdown = {
    present: 0,
    late: 0,
    half_day: 0,
    absent: 0,
    on_leave: 0,
  };
  for (const rec of todayAttendance) {
    if (breakdown[rec.status] !== undefined) {
      breakdown[rec.status] += 1;
    }
  }

  return {
    date: today,
    totalEmployees,
    activeEmployees,
    departmentCount,
    pendingLeaves,
    attendanceToday: {
      marked: todayAttendance.length,
      presentCount: breakdown.present + breakdown.late + breakdown.half_day,
      ...breakdown,
    },
  };
}

async function listMembers(workspaceId) {
  return WorkspaceMember.find({ workspaceId }).sort({ createdAt: 1 }).lean();
}

async function upsertMember(workspaceId, payload) {
  const userId = String(payload?.userId || '').trim();
  if (!userId) throw new ApiError(400, 'userId is required');

  const member = await WorkspaceMember.findOneAndUpdate(
    { workspaceId, userId },
    {
      $set: {
        name: String(payload?.name || '').trim(),
        email: String(payload?.email || '').trim().toLowerCase(),
        role: payload?.role || 'admin',
        isActive: payload?.isActive !== undefined ? Boolean(payload.isActive) : true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return member;
}

async function removeMember(workspaceId, memberId) {
  const deleted = await WorkspaceMember.findOneAndDelete({ _id: memberId, workspaceId });
  if (!deleted) throw new ApiError(404, 'Workspace member not found');
  return deleted;
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invWs = (fn) => withInvalidation(fn, { prefixes: ['ws:'] });

module.exports = {
  listWorkspaces: (...args) => {
    const cache = getHrmsCache();
    const uid = String(args[0]?._id || args[0]?.id || args[0] || 'anon');
    return cache.getOrSet(`ws:list:${uid}`, () => listWorkspaces(...args), 180);
  },
  createWorkspace: invWs(createWorkspace),
  updateWorkspace: invWs(updateWorkspace),
  getWorkspaceSummary: (...args) => {
    const wsId = String(args[0] || 'anon');
    return getHrmsCache().getOrSet(`ws:summary:${wsId}`, () => getWorkspaceSummary(...args), 120);
  },
  listMembers: (...args) => {
    const wsId = String(args[0] || 'anon');
    return getHrmsCache().getOrSet(`ws:members:${wsId}`, () => listMembers(...args), 120);
  },
  upsertMember: invWs(upsertMember),
  removeMember: invWs(removeMember),
};
