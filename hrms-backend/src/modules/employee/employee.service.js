const Employee = require('../../models/Employee.model');
const Department = require('../../models/Department.model');
const Shift = require('../../models/Shift.model');
const Attendance = require('../../models/Attendance.model');
const Payslip = require('../../models/Payslip.model');
const SalaryRevisionRequest = require('../../models/SalaryRevisionRequest.model');
const LeaveType = require('../../models/LeaveType.model');
const LeaveRequest = require('../../models/LeaveRequest.model');
const EmployeeDocument = require('../../models/EmployeeDocument.model');
const EmployeeAsset = require('../../models/EmployeeAsset.model');
const EmployeeAuditLog = require('../../models/EmployeeAuditLog.model');
const EmployeeLocationLog = require('../../models/EmployeeLocationLog.model');
const Workspace = require('../../models/Workspace.model');
const directoryService = require('../directory/directory.service');
const { saveBufferToDisk, deleteFileFromDisk } = require('../../utils/fileStorage');
const { getTodayInTimezone } = require('../../utils/dateTimezone');
const { ApiError } = require('../../utils/ApiError');

async function recordAudit(workspaceId, employeeId, { action, category, summary, user, metadata }) {
  try {
    await EmployeeAuditLog.create({
      workspaceId,
      employeeId,
      action,
      category: category || 'profile',
      summary,
      actorUserId: String(user?._id || user?.id || ''),
      actorName: user?.name || 'Admin',
      metadata: metadata || {},
    });
  } catch {
    // non-fatal audit write
  }
}

function splitFullName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstName: 'Employee', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

// --- Departments (sourced from auth-service) ---
async function listDepartments(workspaceId, req) {
  const [authDepts, empCounts] = await Promise.all([
    directoryService.fetchAuthDepartments(req),
    Employee.aggregate([
      { $match: { workspaceId } },
      { $group: { _id: { $toLower: '$department' }, count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(empCounts.map((r) => [String(r._id || ''), r.count]));

  return authDepts
    .filter((d) => d.is_active !== false)
    .map((d) => {
      const codeKey = String(d.code || '').toLowerCase();
      const nameKey = String(d.name || '').toLowerCase();
      return {
        ...d,
        employeeCount: countMap.get(codeKey) ?? countMap.get(nameKey) ?? 0,
      };
    });
}

async function createDepartment(workspaceId, payload) {
  const name = String(payload?.name || '').trim();
  if (!name) throw new ApiError(400, 'Department name is required');

  const existing = await Department.findOne({ workspaceId, name });
  if (existing) throw new ApiError(409, `Department "${name}" already exists in this workspace`);

  return Department.create({
    workspaceId,
    name,
    code: String(payload?.code || name.slice(0, 6)).trim().toUpperCase(),
    description: String(payload?.description || '').trim(),
  });
}

async function updateDepartment(workspaceId, departmentId, payload) {
  const dept = await Department.findOne({ _id: departmentId, workspaceId });
  if (!dept) throw new ApiError(404, 'Department not found');

  if (payload.name !== undefined) dept.name = String(payload.name).trim();
  if (payload.code !== undefined) dept.code = String(payload.code).trim().toUpperCase();
  if (payload.description !== undefined) dept.description = String(payload.description).trim();
  if (payload.isActive !== undefined) dept.isActive = Boolean(payload.isActive);

  await dept.save();
  return dept;
}

async function deleteDepartment(workspaceId, departmentId) {
  const deleted = await Department.findOneAndDelete({ _id: departmentId, workspaceId });
  if (!deleted) throw new ApiError(404, 'Department not found');
  await Employee.updateMany({ workspaceId, departmentId }, { $set: { departmentId: null } });
  return deleted;
}

async function syncDeletedAuthUsers(workspaceId, req) {
  if (!req) return;
  let authUsers;
  try {
    authUsers = await directoryService.fetchAuthUsers(req);
  } catch {
    // Best-effort sync; do not block employee listing if auth-service is unreachable
    return;
  }
  if (!Array.isArray(authUsers)) return;

  const activeAuthIds = new Set(
    authUsers
      .filter((u) => u.is_active !== false)
      .map((u) => String(u._id || u.id))
      .filter(Boolean)
  );

  const activeLinkedEmployees = await Employee.find({
    workspaceId,
    status: 'active',
    userId: { $nin: [null, ''] },
  })
    .select('_id userId statusChangeReason')
    .lean();

  const toDeactivate = activeLinkedEmployees.filter(
    (emp) => !activeAuthIds.has(String(emp.userId))
  );
  if (toDeactivate.length === 0) return;

  const todayStr = getTodayInTimezone('Asia/Kolkata');
  const ids = toDeactivate.map((e) => e._id);

  await Employee.updateMany(
    { _id: { $in: ids }, workspaceId },
    {
      $set: {
        status: 'deactivated',
        statusActionDate: todayStr,
        statusChangeReason: 'User deleted or deactivated in Auth Service',
      },
    }
  );

  await Promise.all(
    toDeactivate.map((e) =>
      recordAudit(workspaceId, e._id, {
        action: 'status_synced_from_auth',
        category: 'status',
        summary: 'Automatically deactivated because user was deleted or deactivated in Auth Service',
        user: req.user,
      })
    )
  );
}

// --- Employees ---
async function listEmployees(workspaceId, query = {}, req = null) {
  await syncDeletedAuthUsers(workspaceId, req);

  const filter = { workspaceId };
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  if (query.department && query.department !== 'all') {
    filter.department = new RegExp(`^${String(query.department).trim()}$`, 'i');
  }
  if (query.departmentId && query.departmentId !== 'all') {
    filter.departmentId = query.departmentId;
  }
  if (query.search) {
    const regex = new RegExp(String(query.search).trim(), 'i');
    filter.$or = [
      { firstName: regex },
      { lastName: regex },
      { employeeCode: regex },
      { email: regex },
      { designation: regex },
      { department: regex },
    ];
  }

  return Employee.find(filter)
    .populate('departmentId', 'name code')
    .populate('shiftId', 'name startTime endTime')
    .sort({ createdAt: -1 })
    .lean();
}

async function getEmployeeById(workspaceId, employeeId) {
  const emp = await Employee.findOne({ _id: employeeId, workspaceId })
    .populate('departmentId', 'name code')
    .populate('shiftId', 'name startTime endTime')
    .lean();
  if (!emp) throw new ApiError(404, 'Employee not found');
  return emp;
}

async function ensureNotActiveInOtherWorkspace(workspaceId, { userId, email }) {
  if (userId) {
    const otherUserEmp = await Employee.findOne({
      workspaceId: { $ne: workspaceId },
      userId: String(userId),
      status: 'active',
    })
      .select('workspaceId')
      .lean();
    if (otherUserEmp) {
      const otherWs = await Workspace.findById(otherUserEmp.workspaceId).select('name').lean();
      throw new ApiError(
        409,
        `User is already active in workspace "${otherWs?.name || otherUserEmp.workspaceId}". Shift them from that workspace instead.`
      );
    }
  }

  if (email) {
    const otherEmailEmp = await Employee.findOne({
      workspaceId: { $ne: workspaceId },
      email: String(email).trim().toLowerCase(),
      status: 'active',
    })
      .select('workspaceId')
      .lean();
    if (otherEmailEmp) {
      const otherWs = await Workspace.findById(otherEmailEmp.workspaceId).select('name').lean();
      throw new ApiError(
        409,
        `Employee with email "${email}" is already active in workspace "${otherWs?.name || otherEmailEmp.workspaceId}". Shift them from that workspace instead.`
      );
    }
  }
}

async function getNextEmployeeCodeSequence(workspaceId) {
  const existing = await Employee.find({
    workspaceId,
    employeeCode: /^EMP-\d+$/i,
  })
    .select('employeeCode')
    .lean();

  let maxSeq = 0;
  for (const row of existing) {
    const m = String(row.employeeCode || '').match(/^EMP-(\d+)$/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq;
}

async function createEmployee(workspaceId, payload) {
  const firstName = String(payload?.firstName || '').trim();
  if (!firstName) throw new ApiError(400, 'Employee firstName is required');

  const email = String(payload?.email || '').trim().toLowerCase();

  if (payload?.userId) {
    const dupUser = await Employee.findOne({ workspaceId, userId: String(payload.userId) });
    if (dupUser) {
      throw new ApiError(409, 'This auth-service user is already added to this workspace');
    }
  }

  const nextStatus = payload?.status || 'active';
  if (!['active', 'deactivated'].includes(nextStatus)) {
    throw new ApiError(400, 'Employee status must be active or deactivated');
  }
  if (nextStatus === 'active') {
    await ensureNotActiveInOtherWorkspace(workspaceId, { userId: payload?.userId, email });
  }

  let employeeCode = String(payload?.employeeCode || '').trim().toUpperCase();
  if (!employeeCode) {
    const maxSeq = await getNextEmployeeCodeSequence(workspaceId);
    employeeCode = `EMP-${String(maxSeq + 1).padStart(4, '0')}`;
  }

  const existing = await Employee.findOne({ workspaceId, employeeCode });
  if (existing) {
    throw new ApiError(409, `Employee code "${employeeCode}" already exists in this workspace`);
  }

  let shiftId = payload?.shiftId || null;
  if (!shiftId) {
    const defaultShift = await Shift.findOne({ workspaceId, isDefault: true }).select('_id');
    shiftId = defaultShift?._id || null;
  }

  const employee = await Employee.create({
    workspaceId,
    employeeCode,
    userId: payload?.userId ? String(payload.userId) : null,
    firstName,
    lastName: String(payload?.lastName || '').trim(),
    email: String(payload?.email || '').trim().toLowerCase(),
    phone: String(payload?.phone || '').trim(),
    department: String(payload?.department || '').trim(),
    departmentId: payload?.departmentId || null,
    designation: String(payload?.designation || '').trim(),
    shiftId,
    reportingManagerId: payload?.reportingManagerId || null,
    joiningDate: payload?.joiningDate ? new Date(payload.joiningDate) : new Date(),
    employmentType: payload?.employmentType || 'full_time',
    status: payload?.status || 'active',
    salaryStructure: {
      basic: Number(payload?.salaryStructure?.basic || 0),
      hra: Number(payload?.salaryStructure?.hra || 0),
      allowances: Number(payload?.salaryStructure?.allowances || 0),
      deductions: Number(payload?.salaryStructure?.deductions || 0),
    },
    notes: String(payload?.notes || '').trim(),
  });

  return getEmployeeById(workspaceId, employee._id);
}

async function importFromAuthUsers(workspaceId, payload, req) {
  const userIds = Array.isArray(payload?.userIds)
    ? payload.userIds.map((id) => String(id).trim()).filter(Boolean)
    : [];

  if (userIds.length === 0) {
    throw new ApiError(400, 'Select at least one auth-service user to add');
  }

  const [authUsers, existingEmployees, otherWorkspaceEmployees, defaultShift, maxSeq] =
    await Promise.all([
      directoryService.fetchAuthUsers(req),
      Employee.find({ workspaceId, userId: { $in: userIds } }).select('userId').lean(),
      Employee.find({
        workspaceId: { $ne: workspaceId },
        userId: { $in: userIds },
        status: 'active',
      })
        .select('userId workspaceId')
        .lean(),
      Shift.findOne({ workspaceId, isDefault: true }).select('_id').lean(),
      getNextEmployeeCodeSequence(workspaceId),
    ]);

  const existingUserIds = new Set(existingEmployees.map((e) => String(e.userId)));
  const otherWsUserMap = new Map(
    otherWorkspaceEmployees.map((e) => [String(e.userId), String(e.workspaceId)])
  );
  const otherWsIds = [...new Set(otherWorkspaceEmployees.map((e) => String(e.workspaceId)))];
  const otherWsDocs = otherWsIds.length
    ? await Workspace.find({ _id: { $in: otherWsIds } }).select('name').lean()
    : [];
  const otherWsNameMap = new Map(otherWsDocs.map((w) => [String(w._id), w.name]));
  const authUserMap = new Map(authUsers.map((u) => [String(u._id || u.id), u]));

  let seq = maxSeq;
  const shiftId = payload?.shiftId || defaultShift?._id || null;
  const toInsert = [];
  let skippedCount = 0;
  const skippedOtherWorkspaceDetails = [];

  for (const uid of userIds) {
    if (existingUserIds.has(uid)) {
      skippedCount += 1;
      continue;
    }
    if (otherWsUserMap.has(uid)) {
      skippedCount += 1;
      const otherWsId = otherWsUserMap.get(uid);
      const authUser = authUserMap.get(uid);
      skippedOtherWorkspaceDetails.push({
        userId: uid,
        name: authUser?.name || uid,
        workspaceName: otherWsNameMap.get(otherWsId) || otherWsId,
      });
      continue;
    }
    const authUser = authUserMap.get(uid);
    if (!authUser) {
      skippedCount += 1;
      continue;
    }

    seq += 1;
    const { firstName, lastName } = splitFullName(authUser.name);
    const employeeCode = `EMP-${String(seq).padStart(4, '0')}`;

    toInsert.push({
      workspaceId,
      employeeCode,
      userId: uid,
      firstName,
      lastName,
      email: String(authUser.email || '').trim().toLowerCase(),
      phone: String(authUser.phone || '').trim(),
      department: String(authUser.department || '').trim(),
      designation: String(payload?.designation || '').trim(),
      shiftId,
      employmentType: payload?.employmentType || 'full_time',
      status: 'active',
      salaryStructure: {
        basic: Number(payload?.salaryStructure?.basic || 0),
        hra: Number(payload?.salaryStructure?.hra || 0),
        allowances: Number(payload?.salaryStructure?.allowances || 0),
        deductions: Number(payload?.salaryStructure?.deductions || 0),
      },
    });
  }

  const created = toInsert.length > 0 ? await Employee.insertMany(toInsert) : [];
  return {
    createdCount: created.length,
    skippedCount,
    skippedOtherWorkspace: skippedOtherWorkspaceDetails.length,
    skippedOtherWorkspaceDetails,
    employees: created,
  };
}

async function updateEmployee(workspaceId, employeeId, payload, req = null) {
  const emp = await Employee.findOne({ _id: employeeId, workspaceId });
  if (!emp) throw new ApiError(404, 'Employee not found');

  const todayStr = getTodayInTimezone('Asia/Kolkata');

  if (payload.status !== undefined) {
    if (!['active', 'deactivated'].includes(payload.status)) {
      throw new ApiError(400, 'Employee status must be active or deactivated');
    }
    if (payload.status === 'active' && emp.status !== 'active') {
      if (emp.userId && req) {
        try {
          const authUsers = await directoryService.fetchAuthUsers(req);
          const match = authUsers.find((u) => String(u._id || u.id) === String(emp.userId));
          if (!match || match.is_active === false) {
            throw new ApiError(
              409,
              'Cannot activate employee because the linked user was deleted or deactivated in Auth Service'
            );
          }
        } catch (err) {
          if (err instanceof ApiError && err.statusCode === 409) throw err;
        }
      }
      await ensureNotActiveInOtherWorkspace(workspaceId, {
        userId: emp.userId || payload.userId,
        email: emp.userId ? emp.email : (payload.email !== undefined ? payload.email : emp.email),
      });
    }
  }

  if (payload.statusActionDate !== undefined) {
    const actionDate = String(payload.statusActionDate || '').trim();
    if (actionDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(actionDate)) {
        throw new ApiError(400, 'Action Date must be in YYYY-MM-DD format');
      }
      if (actionDate > todayStr) {
        throw new ApiError(400, 'Action Date cannot be a future date');
      }
    }
    emp.statusActionDate = actionDate;
  }

  if (payload.statusChangeReason !== undefined) {
    const reason = String(payload.statusChangeReason || '').trim();
    if (reason.length > 200) {
      throw new ApiError(400, 'Reason for deactivation must be at most 200 characters');
    }
    emp.statusChangeReason = reason;
  }

  const isAuthLinked = Boolean(emp.userId);
  const authManagedFields = new Set([
    'firstName',
    'lastName',
    'email',
    'phone',
    'department',
    'userId',
  ]);

  const simpleFields = [
    'firstName',
    'lastName',
    'email',
    'phone',
    'department',
    'designation',
    'employmentType',
    'status',
    'businessUnit',
    'officialPhone',
    'notes',
    'userId',
  ];
  for (const field of simpleFields) {
    if (isAuthLinked && authManagedFields.has(field)) continue;
    if (payload[field] !== undefined) {
      emp[field] = payload[field];
    }
  }
  for (const boolField of ['hasOfficialPhone', 'hasLaptop', 'isKitEngineer']) {
    if (payload[boolField] !== undefined) {
      emp[boolField] = Boolean(payload[boolField]);
    }
  }
  if (payload.employeeCode !== undefined) {
    const nextCode = String(payload.employeeCode).trim().toUpperCase();
    if (nextCode && nextCode !== emp.employeeCode) {
      const dup = await Employee.findOne({
        workspaceId,
        employeeCode: nextCode,
        _id: { $ne: emp._id },
      });
      if (dup) throw new ApiError(409, `Employee code "${nextCode}" already exists`);
      emp.employeeCode = nextCode;
    }
  }
  if (payload.departmentId !== undefined) emp.departmentId = payload.departmentId || null;
  if (payload.shiftId !== undefined) emp.shiftId = payload.shiftId || null;
  if (payload.reportingManagerId !== undefined)
    emp.reportingManagerId = payload.reportingManagerId || null;
  if (payload.joiningDate !== undefined) emp.joiningDate = new Date(payload.joiningDate);
  if (payload.salaryTemplateId !== undefined) emp.salaryTemplateId = payload.salaryTemplateId || null;
  if (payload.attendanceTemplateId !== undefined) {
    const nextTplId = payload.attendanceTemplateId ? String(payload.attendanceTemplateId) : null;
    if (nextTplId && emp.attendanceTemplateId && String(emp.attendanceTemplateId) !== nextTplId) {
      const AttendanceSettings = require('../../models/AttendanceSettings.model');
      const attSettings = await AttendanceSettings.findOne({ workspaceId })
        .select('attendanceTemplates')
        .lean();
      const currentTpl = (attSettings?.attendanceTemplates || []).find(
        (t) => String(t._id) === String(emp.attendanceTemplateId)
      );
      if (currentTpl) {
        throw new ApiError(
          409,
          `Employee is already assigned to "${currentTpl.name}". Use Shift Template to move them.`
        );
      }
    }
    emp.attendanceTemplateId = nextTplId;
  }
  if (payload.liveTrackingEnabled !== undefined) {
    emp.liveTrackingEnabled = Boolean(payload.liveTrackingEnabled);
  }
  if (payload.personal && typeof payload.personal === 'object') {
    const existingPersonal = emp.personal?.toObject ? emp.personal.toObject() : emp.personal || {};
    const nextPersonal = {
      ...existingPersonal,
      ...payload.personal,
      presentAddress: {
        ...(existingPersonal.presentAddress || {}),
        ...(payload.personal.presentAddress || {}),
      },
      permanentAddressDetails: {
        ...(existingPersonal.permanentAddressDetails || {}),
        ...(payload.personal.permanentAddressDetails || {}),
      },
    };
    if (payload.personal.presentAddress && !payload.personal.currentAddress) {
      const p = nextPersonal.presentAddress;
      const formatted = [p.line1, p.line2, p.city, p.state, p.postalCode].filter(Boolean).join(', ');
      if (formatted) nextPersonal.currentAddress = formatted;
    }
    if (payload.personal.permanentAddressDetails && !payload.personal.permanentAddress) {
      const p = nextPersonal.permanentAddressDetails;
      const formatted = [p.line1, p.line2, p.city, p.state, p.postalCode].filter(Boolean).join(', ');
      if (formatted) nextPersonal.permanentAddress = formatted;
    }
    emp.personal = nextPersonal;
  }
  if (payload.emergencyContact && typeof payload.emergencyContact === 'object') {
    emp.emergencyContact = { ...(emp.emergencyContact?.toObject ? emp.emergencyContact.toObject() : emp.emergencyContact || {}), ...payload.emergencyContact };
  }
  if (payload.bankDetails && typeof payload.bankDetails === 'object') {
    emp.bankDetails = { ...(emp.bankDetails?.toObject ? emp.bankDetails.toObject() : emp.bankDetails || {}), ...payload.bankDetails };
  }
  if (payload.statutoryIds && typeof payload.statutoryIds === 'object') {
    emp.statutoryIds = { ...(emp.statutoryIds?.toObject ? emp.statutoryIds.toObject() : emp.statutoryIds || {}), ...payload.statutoryIds };
  }
  if (payload.salaryStructure && typeof payload.salaryStructure === 'object') {
    emp.salaryStructure = {
      basic: Number(payload.salaryStructure.basic ?? emp.salaryStructure?.basic ?? 0),
      hra: Number(payload.salaryStructure.hra ?? emp.salaryStructure?.hra ?? 0),
      allowances: Number(
        payload.salaryStructure.allowances ?? emp.salaryStructure?.allowances ?? 0
      ),
      deductions: Number(
        payload.salaryStructure.deductions ?? emp.salaryStructure?.deductions ?? 0
      ),
    };
  }

  await emp.save();
  return getEmployeeById(workspaceId, emp._id);
}

async function deleteEmployee() {
  throw new ApiError(405, 'Employees cannot be deleted; deactivate the employee instead');
}

async function getEmployeeAttendance(workspaceId, employeeId, { month, year } = {}) {
  const now = new Date();
  const m = Number(month) || now.getMonth() + 1;
  const y = Number(year) || now.getFullYear();
  const prefix = `${y}-${String(m).padStart(2, '0')}`;

  const records = await Attendance.find({
    workspaceId,
    employeeId,
    date: { $regex: `^${prefix}` },
  })
    .sort({ date: -1 })
    .lean();

  const summary = {
    month: m,
    year: y,
    totalMarked: records.length,
    present: records.filter((r) => r.status === 'present').length,
    late: records.filter((r) => r.status === 'late').length,
    halfDay: records.filter((r) => r.status === 'half_day').length,
    absent: records.filter((r) => r.status === 'absent').length,
    onLeave: records.filter((r) => r.status === 'on_leave').length,
    workMinutes: records.reduce((s, r) => s + (r.workMinutes || 0), 0),
    overtimeMinutes: records.reduce((s, r) => s + (r.overtimeMinutes || 0), 0),
  };

  return { summary, records };
}

async function getEmployeeSalaryOverview(workspaceId, employeeId) {
  const [employee, payslips, revisions] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId }).lean(),
    Payslip.find({ workspaceId, employeeId }).sort({ year: -1, month: -1 }).limit(12).lean(),
    SalaryRevisionRequest.find({ workspaceId, employeeId }).sort({ createdAt: -1 }).lean(),
  ]);
  if (!employee) throw new ApiError(404, 'Employee not found');
  return {
    salaryStructure: employee.salaryStructure || { basic: 0, hra: 0, allowances: 0, deductions: 0 },
    latestPayslip: payslips[0] || null,
    payslips,
    revisions,
  };
}

async function getEmployeeYtdStatement(workspaceId, employeeId, { year } = {}) {
  const y = Number(year) || new Date().getFullYear();
  const payslips = await Payslip.find({ workspaceId, employeeId, year: y })
    .sort({ month: 1 })
    .lean();

  const totals = payslips.reduce(
    (acc, p) => ({
      basic: acc.basic + (p.basic || 0),
      hra: acc.hra + (p.hra || 0),
      allowances: acc.allowances + (p.allowances || 0),
      grossPay: acc.grossPay + (p.grossPay || 0),
      deductions: acc.deductions + (p.deductions || 0),
      netPay: acc.netPay + (p.netPay || 0),
      payableDays: acc.payableDays + (p.payableDays || 0),
    }),
    { basic: 0, hra: 0, allowances: 0, grossPay: 0, deductions: 0, netPay: 0, payableDays: 0 }
  );

  return { year: y, totals, monthly: payslips };
}

async function getEmployeeLeaves(workspaceId, employeeId) {
  const [leaveTypes, requests] = await Promise.all([
    LeaveType.find({ workspaceId, isActive: true }).lean(),
    LeaveRequest.find({ workspaceId, employeeId })
      .populate('leaveTypeId', 'name code isPaid')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const usedByType = new Map();
  for (const r of requests) {
    if (r.status === 'approved') {
      const tid = String(r.leaveTypeId?._id || r.leaveTypeId);
      usedByType.set(tid, (usedByType.get(tid) || 0) + (r.days || 0));
    }
  }

  const balances = leaveTypes.map((lt) => {
    const used = usedByType.get(String(lt._id)) || 0;
    return {
      leaveTypeId: lt._id,
      name: lt.name,
      code: lt.code,
      isPaid: lt.isPaid,
      annualQuota: lt.annualQuota,
      used,
      remaining: Math.max(0, (lt.annualQuota || 0) - used),
    };
  });

  return { balances, requests };
}

async function uploadEmployeeFile(workspaceId, employeeId, file, folder = 'documents') {
  if (!file) throw new ApiError(400, 'File is required');
  return saveBufferToDisk({
    workspaceId,
    employeeId,
    folder: folder === 'assets' ? 'assets' : 'documents',
    originalName: file.originalname,
    buffer: file.buffer,
    mimeType: file.mimetype,
  });
}

async function listEmployeeDocuments(workspaceId, employeeId) {
  return EmployeeDocument.find({ workspaceId, employeeId }).sort({ createdAt: -1 }).lean();
}

async function addEmployeeDocument(workspaceId, employeeId, payload, user, file = null) {
  if (!payload?.title) throw new ApiError(400, 'Document title is required');

  let fileMeta = {};
  if (file) {
    fileMeta = await saveBufferToDisk({
      workspaceId,
      employeeId,
      folder: 'documents',
      originalName: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype,
    });
  }

  const doc = await EmployeeDocument.create({
    ...payload,
    ...fileMeta,
    verified: payload?.verified === true || payload?.verified === 'true',
    workspaceId,
    employeeId,
    uploadedByName: user?.name || 'Admin',
  });
  await recordAudit(workspaceId, employeeId, {
    action: 'document_added',
    category: 'document',
    summary: `Added document "${doc.title}" (${doc.category})`,
    user,
  });
  return doc;
}

async function updateEmployeeDocument(workspaceId, employeeId, docId, payload, user) {
  const doc = await EmployeeDocument.findOneAndUpdate(
    { _id: docId, workspaceId, employeeId },
    { $set: payload },
    { new: true }
  );
  if (!doc) throw new ApiError(404, 'Document not found');
  await recordAudit(workspaceId, employeeId, {
    action: 'document_updated',
    category: 'document',
    summary: `Updated document "${doc.title}"`,
    user,
  });
  return doc;
}

async function deleteEmployeeDocument(workspaceId, employeeId, docId, user) {
  const doc = await EmployeeDocument.findOneAndDelete({ _id: docId, workspaceId, employeeId });
  if (!doc) throw new ApiError(404, 'Document not found');
  await deleteFileFromDisk(doc.filePath || doc.fileUrl);
  await recordAudit(workspaceId, employeeId, {
    action: 'document_deleted',
    category: 'document',
    summary: `Removed document "${doc.title}"`,
    user,
  });
}

async function listEmployeeAssets(workspaceId, employeeId) {
  return EmployeeAsset.find({ workspaceId, employeeId }).sort({ createdAt: -1 }).lean();
}

async function addEmployeeAsset(workspaceId, employeeId, payload, user, files = []) {
  if (!payload?.assetName || !payload?.assetCode) {
    throw new ApiError(400, 'Asset name and code are required');
  }

  const attachments = [];
  if (Array.isArray(files) && files.length > 0) {
    for (const f of files) {
      const saved = await saveBufferToDisk({
        workspaceId,
        employeeId,
        folder: 'assets',
        originalName: f.originalname,
        buffer: f.buffer,
        mimeType: f.mimetype,
      });
      attachments.push(saved);
    }
  }

  const asset = await EmployeeAsset.create({
    ...payload,
    ...(attachments.length > 0 ? { attachments } : {}),
    workspaceId,
    employeeId,
  });
  await recordAudit(workspaceId, employeeId, {
    action: 'asset_assigned',
    category: 'asset',
    summary: `Assigned asset "${asset.assetName}" (${asset.assetCode})`,
    user,
  });
  return asset;
}

async function updateEmployeeAsset(workspaceId, employeeId, assetId, payload, user, files = []) {
  const existing = await EmployeeAsset.findOne({ _id: assetId, workspaceId, employeeId });
  if (!existing) throw new ApiError(404, 'Asset not found');

  const newAttachments = [];
  if (Array.isArray(files) && files.length > 0) {
    for (const f of files) {
      const saved = await saveBufferToDisk({
        workspaceId,
        employeeId,
        folder: 'assets',
        originalName: f.originalname,
        buffer: f.buffer,
        mimeType: f.mimetype,
      });
      newAttachments.push(saved);
    }
  }

  const updateOps = { $set: payload };
  if (newAttachments.length > 0) {
    updateOps.$push = { attachments: { $each: newAttachments } };
  }

  const asset = await EmployeeAsset.findOneAndUpdate(
    { _id: assetId, workspaceId, employeeId },
    updateOps,
    { new: true }
  );
  await recordAudit(workspaceId, employeeId, {
    action: 'asset_updated',
    category: 'asset',
    summary: `Updated asset "${asset.assetName}" (${asset.status})`,
    user,
  });
  return asset;
}

async function deleteEmployeeAsset(workspaceId, employeeId, assetId, user) {
  const asset = await EmployeeAsset.findOneAndDelete({ _id: assetId, workspaceId, employeeId });
  if (!asset) throw new ApiError(404, 'Asset not found');
  if (Array.isArray(asset.attachments)) {
    for (const att of asset.attachments) {
      await deleteFileFromDisk(att.filePath || att.fileUrl);
    }
  }
  await recordAudit(workspaceId, employeeId, {
    action: 'asset_removed',
    category: 'asset',
    summary: `Removed asset "${asset.assetName}"`,
    user,
  });
}

async function getEmployeeLiveLocation(workspaceId, employeeId, { date } = {}) {
  const [emp, workspace] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId }).lean(),
    Workspace.findById(workspaceId).select('timezone').lean(),
  ]);
  if (!emp) throw new ApiError(404, 'Employee not found');

  let targetDate = date;
  if (!targetDate) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: workspace?.timezone || 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const get = (t) => parts.find((p) => p.type === t)?.value || '00';
      targetDate = `${get('year')}-${get('month')}-${get('day')}`;
    } catch {
      targetDate = getTodayInTimezone('Asia/Kolkata');
    }
  }

  const [todayAttendance, movements] = await Promise.all([
    Attendance.findOne({ workspaceId, employeeId, date: targetDate }).lean(),
    EmployeeLocationLog.find({ workspaceId, employeeId, date: targetDate })
      .sort({ recordedAt: 1 })
      .limit(500)
      .lean(),
  ]);

  const punches = todayAttendance?.punches || [];
  const breaks = todayAttendance?.breaks || [];
  const isPunchedIn = punches.some((p) => p.checkIn && !p.checkOut);
  const isOnBreak = breaks.some((b) => b.startTime && !b.endTime);

  let trackingState = 'offline';
  if (isPunchedIn && isOnBreak) trackingState = 'on_break';
  else if (isPunchedIn) trackingState = 'tracking';
  else if (punches.length > 0 || todayAttendance?.checkOut) trackingState = 'punched_out';

  const latestMove = movements.length > 0 ? movements[movements.length - 1] : null;
  const lastPunch = punches.length > 0 ? punches[punches.length - 1] : null;

  return {
    employeeId: emp._id,
    userId: emp.userId || null,
    date: targetDate,
    liveTrackingEnabled: Boolean(emp.liveTrackingEnabled),
    trackingState,
    status: trackingState === 'tracking' ? 'checked_in' : trackingState,
    lastSeenAt: latestMove?.recordedAt || todayAttendance?.updatedAt || emp.updatedAt,
    source: latestMove?.source || todayAttendance?.source || 'manual',
    latitude: latestMove?.latitude ?? lastPunch?.outLatitude ?? lastPunch?.latitude ?? null,
    longitude: latestMove?.longitude ?? lastPunch?.outLongitude ?? lastPunch?.longitude ?? null,
    address:
      latestMove?.address ||
      lastPunch?.outLocationAddress ||
      lastPunch?.locationAddress ||
      '',
    movements,
  };
}

async function getEmployeeAuditLogs(workspaceId, employeeId, { category } = {}) {
  const filter = { workspaceId, employeeId };
  if (category && category !== 'all') filter.category = category;
  return EmployeeAuditLog.find(filter).sort({ createdAt: -1 }).limit(100).lean();
}

async function shiftEmployeeWorkspace(workspaceId, employeeId, payload, user) {
  const targetWorkspaceId = String(payload?.targetWorkspaceId || '').trim();
  if (!targetWorkspaceId) {
    throw new ApiError(400, 'targetWorkspaceId is required');
  }
  if (String(targetWorkspaceId) === String(workspaceId)) {
    throw new ApiError(400, 'Employee is already in this workspace');
  }

  const sourceEmp = await Employee.findOne({ _id: employeeId, workspaceId });
  if (!sourceEmp) {
    throw new ApiError(404, 'Employee not found in source workspace');
  }
  if (sourceEmp.status !== 'active') {
    throw new ApiError(
      400,
      `Only active employees can be shifted (current status: ${sourceEmp.status})`
    );
  }

  const [sourceWs, targetWs] = await Promise.all([
    Workspace.findById(workspaceId).select('name').lean(),
    Workspace.findById(targetWorkspaceId).select('name status').lean(),
  ]);
  if (!targetWs) {
    throw new ApiError(404, 'Target workspace not found');
  }
  if (targetWs.status !== 'active') {
    throw new ApiError(400, 'Cannot shift employee to an archived workspace');
  }

  const targetMatchOr = [];
  if (sourceEmp.userId) targetMatchOr.push({ userId: sourceEmp.userId });
  if (sourceEmp.email) targetMatchOr.push({ email: sourceEmp.email });

  let existingInTarget = null;
  if (targetMatchOr.length > 0) {
    existingInTarget = await Employee.findOne({
      workspaceId: targetWorkspaceId,
      $or: targetMatchOr,
    });
    if (existingInTarget && existingInTarget.status === 'active') {
      throw new ApiError(409, `Employee is already active in workspace "${targetWs.name}"`);
    }
  }

  let targetShiftId = payload?.targetShiftId || null;
  if (targetShiftId) {
    const validShift = await Shift.findOne({
      _id: targetShiftId,
      workspaceId: targetWorkspaceId,
    })
      .select('_id')
      .lean();
    if (!validShift) {
      throw new ApiError(400, 'Selected shift does not belong to the target workspace');
    }
  } else {
    const defaultShift = await Shift.findOne({
      workspaceId: targetWorkspaceId,
      isDefault: true,
    })
      .select('_id')
      .lean();
    targetShiftId = defaultShift?._id || null;
  }

  const reason = String(payload?.reason || '').trim();
  const dateTag = getTodayInTimezone('Asia/Kolkata');
  const transferOutNote = `[Shifted to ${targetWs.name} on ${dateTag}${reason ? `: ${reason}` : ''}]`;
  const transferInNote = `[Shifted from ${sourceWs?.name || workspaceId} on ${dateTag}${reason ? `: ${reason}` : ''}]`;

  sourceEmp.status = 'deactivated';
  sourceEmp.notes = [sourceEmp.notes, transferOutNote].filter(Boolean).join('\n');
  await sourceEmp.save();

  let targetEmp;
  if (existingInTarget) {
    existingInTarget.firstName = sourceEmp.firstName;
    existingInTarget.lastName = sourceEmp.lastName;
    existingInTarget.email = sourceEmp.email;
    existingInTarget.phone = sourceEmp.phone;
    existingInTarget.department = sourceEmp.department;
    existingInTarget.designation = sourceEmp.designation;
    existingInTarget.shiftId = targetShiftId;
    existingInTarget.employmentType = sourceEmp.employmentType;
    existingInTarget.status = 'active';
    existingInTarget.liveTrackingEnabled = Boolean(sourceEmp.liveTrackingEnabled);
    existingInTarget.salaryStructure = {
      basic: Number(sourceEmp.salaryStructure?.basic || 0),
      hra: Number(sourceEmp.salaryStructure?.hra || 0),
      allowances: Number(sourceEmp.salaryStructure?.allowances || 0),
      deductions: Number(sourceEmp.salaryStructure?.deductions || 0),
    };
    existingInTarget.notes = [existingInTarget.notes, transferInNote].filter(Boolean).join('\n');
    targetEmp = await existingInTarget.save();
  } else {
    let employeeCode = sourceEmp.employeeCode;
    const codeExists = await Employee.findOne({
      workspaceId: targetWorkspaceId,
      employeeCode,
    })
      .select('_id')
      .lean();
    if (codeExists) {
      let seq = (await Employee.countDocuments({ workspaceId: targetWorkspaceId })) + 1;
      while (
        await Employee.findOne({
          workspaceId: targetWorkspaceId,
          employeeCode: `EMP-${String(seq).padStart(4, '0')}`,
        })
          .select('_id')
          .lean()
      ) {
        seq += 1;
      }
      employeeCode = `EMP-${String(seq).padStart(4, '0')}`;
    }

    targetEmp = await Employee.create({
      workspaceId: targetWorkspaceId,
      employeeCode,
      userId: sourceEmp.userId || null,
      firstName: sourceEmp.firstName,
      lastName: sourceEmp.lastName,
      email: sourceEmp.email,
      phone: sourceEmp.phone,
      department: sourceEmp.department,
      designation: sourceEmp.designation,
      shiftId: targetShiftId,
      joiningDate: sourceEmp.joiningDate || new Date(),
      employmentType: sourceEmp.employmentType || 'full_time',
      status: 'active',
      liveTrackingEnabled: Boolean(sourceEmp.liveTrackingEnabled),
      salaryStructure: {
        basic: Number(sourceEmp.salaryStructure?.basic || 0),
        hra: Number(sourceEmp.salaryStructure?.hra || 0),
        allowances: Number(sourceEmp.salaryStructure?.allowances || 0),
        deductions: Number(sourceEmp.salaryStructure?.deductions || 0),
      },
      notes: transferInNote,
    });
  }

  await Promise.all([
    recordAudit(workspaceId, sourceEmp._id, {
      action: 'workspace_shifted_out',
      category: 'profile',
      summary: `Shifted to workspace "${targetWs.name}"${reason ? ` (${reason})` : ''}`,
      user,
      metadata: {
        targetWorkspaceId,
        targetWorkspaceName: targetWs.name,
        targetEmployeeId: String(targetEmp._id),
      },
    }),
    recordAudit(targetWorkspaceId, targetEmp._id, {
      action: 'workspace_shifted_in',
      category: 'profile',
      summary: `Shifted from workspace "${sourceWs?.name || workspaceId}"${reason ? ` (${reason})` : ''}`,
      user,
      metadata: {
        sourceWorkspaceId: String(workspaceId),
        sourceWorkspaceName: sourceWs?.name || '',
        sourceEmployeeId: String(sourceEmp._id),
      },
    }),
  ]);

  return {
    sourceEmployee: sourceEmp,
    targetEmployee: await getEmployeeById(targetWorkspaceId, targetEmp._id),
    targetWorkspace: { _id: targetWorkspaceId, name: targetWs.name },
  };
}

async function listOtherWorkspaceUsers(workspaceId) {
  const otherEmps = await Employee.find({
    workspaceId: { $ne: workspaceId },
    status: 'active',
  })
    .select('userId email workspaceId')
    .lean();

  if (otherEmps.length === 0) return [];
  const wsIds = [...new Set(otherEmps.map((e) => String(e.workspaceId)))];
  const wss = await Workspace.find({ _id: { $in: wsIds }, status: 'active' }).select('name').lean();
  const wsMap = new Map(wss.map((w) => [String(w._id), w.name]));

  return otherEmps
    .filter((e) => wsMap.has(String(e.workspaceId)))
    .map((e) => ({
      userId: e.userId ? String(e.userId) : null,
      email: e.email ? String(e.email).toLowerCase() : null,
      workspaceId: String(e.workspaceId),
      workspaceName: wsMap.get(String(e.workspaceId)),
    }));
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invEmp = (fn) =>
  withInvalidation(fn, { prefixes: ['emp:', 'dir:', 'ws:', 'att:', 'empatt:', 'salary:', 'payroll:'] });

module.exports = {
  listDepartments: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`emp:depts:${wsId}`, () => listDepartments(...args), 180);
  },
  createDepartment: invEmp(createDepartment),
  updateDepartment: invEmp(updateDepartment),
  deleteDepartment: invEmp(deleteDepartment),
  listEmployees: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `emp:list:${wsId}:${cache.hashQuery(args[1])}`,
      () => listEmployees(...args),
      60
    );
  },
  listOtherWorkspaceUsers,
  getEmployeeById: (...args) => {
    const wsId = String(args[0] || 'default');
    const empId = String(args[1] || '');
    return getHrmsCache().getOrSet(
      `emp:item:${wsId}:${empId}`,
      () => getEmployeeById(...args),
      180
    );
  },
  createEmployee: invEmp(createEmployee),
  importFromAuthUsers: invEmp(importFromAuthUsers),
  updateEmployee: invEmp(updateEmployee),
  deleteEmployee: invEmp(deleteEmployee),
  shiftEmployeeWorkspace: invEmp(shiftEmployeeWorkspace),
  recordAudit,
  getEmployeeAttendance,
  getEmployeeSalaryOverview,
  getEmployeeYtdStatement,
  getEmployeeLeaves,
  uploadEmployeeFile,
  listEmployeeDocuments,
  addEmployeeDocument: invEmp(addEmployeeDocument),
  updateEmployeeDocument: invEmp(updateEmployeeDocument),
  deleteEmployeeDocument: invEmp(deleteEmployeeDocument),
  listEmployeeAssets,
  addEmployeeAsset: invEmp(addEmployeeAsset),
  updateEmployeeAsset: invEmp(updateEmployeeAsset),
  deleteEmployeeAsset: invEmp(deleteEmployeeAsset),
  getEmployeeLiveLocation,
  getEmployeeAuditLogs,
};
