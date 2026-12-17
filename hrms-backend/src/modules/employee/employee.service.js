const Employee = require('../../models/Employee.model');
const Department = require('../../models/Department.model');
const Shift = require('../../models/Shift.model');
const directoryService = require('../directory/directory.service');
const { ApiError } = require('../../utils/ApiError');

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

// --- Employees ---
async function listEmployees(workspaceId, query = {}) {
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

async function createEmployee(workspaceId, payload) {
  const firstName = String(payload?.firstName || '').trim();
  if (!firstName) throw new ApiError(400, 'Employee firstName is required');

  if (payload?.userId) {
    const dupUser = await Employee.findOne({ workspaceId, userId: String(payload.userId) });
    if (dupUser) {
      throw new ApiError(409, 'This auth-service user is already added to this workspace');
    }
  }

  let employeeCode = String(payload?.employeeCode || '').trim().toUpperCase();
  if (!employeeCode) {
    const count = await Employee.countDocuments({ workspaceId });
    employeeCode = `EMP-${String(count + 1).padStart(4, '0')}`;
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

  const [authUsers, existingEmployees, defaultShift, totalCount] = await Promise.all([
    directoryService.fetchAuthUsers(req),
    Employee.find({ workspaceId, userId: { $in: userIds } }).select('userId').lean(),
    Shift.findOne({ workspaceId, isDefault: true }).select('_id').lean(),
    Employee.countDocuments({ workspaceId }),
  ]);

  const existingUserIds = new Set(existingEmployees.map((e) => String(e.userId)));
  const authUserMap = new Map(authUsers.map((u) => [String(u._id || u.id), u]));

  let seq = totalCount;
  const shiftId = payload?.shiftId || defaultShift?._id || null;
  const toInsert = [];
  let skippedCount = 0;

  for (const uid of userIds) {
    if (existingUserIds.has(uid)) {
      skippedCount += 1;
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
    employees: created,
  };
}

async function updateEmployee(workspaceId, employeeId, payload) {
  const emp = await Employee.findOne({ _id: employeeId, workspaceId });
  if (!emp) throw new ApiError(404, 'Employee not found');

  const simpleFields = [
    'firstName',
    'lastName',
    'email',
    'phone',
    'department',
    'designation',
    'employmentType',
    'status',
    'notes',
    'userId',
  ];
  for (const field of simpleFields) {
    if (payload[field] !== undefined) {
      emp[field] = payload[field];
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

async function deleteEmployee(workspaceId, employeeId) {
  const deleted = await Employee.findOneAndDelete({ _id: employeeId, workspaceId });
  if (!deleted) throw new ApiError(404, 'Employee not found');
  return deleted;
}

module.exports = {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  listEmployees,
  getEmployeeById,
  createEmployee,
  importFromAuthUsers,
  updateEmployee,
  deleteEmployee,
};
