const PayrollRun = require('../../models/PayrollRun.model');
const Payslip = require('../../models/Payslip.model');
const Employee = require('../../models/Employee.model');
const Attendance = require('../../models/Attendance.model');
const { ApiError } = require('../../utils/ApiError');

function daysInMonth(month, year) {
  return new Date(year, month, 0).getDate();
}

async function listPayrollRuns(workspaceId) {
  return PayrollRun.find({ workspaceId }).sort({ year: -1, month: -1 }).lean();
}

async function generatePayrollRun(workspaceId, payload, user) {
  const month = Number(payload?.month);
  const year = Number(payload?.year);
  if (!month || month < 1 || month > 12 || !year) {
    throw new ApiError(400, 'Valid month (1-12) and year are required');
  }

  const existing = await PayrollRun.findOne({ workspaceId, month, year });
  if (existing && existing.status !== 'draft') {
    throw new ApiError(400, `Payroll for ${month}/${year} is already ${existing.status}`);
  }

  const totalMonthDays = daysInMonth(month, year);
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;

  const [employees, attendanceRecords] = await Promise.all([
    Employee.find({ workspaceId, status: 'active' }).lean(),
    Attendance.find({ workspaceId, date: { $regex: `^${prefix}` } }).lean(),
  ]);

  const attByEmp = new Map();
  for (const rec of attendanceRecords) {
    const k = String(rec.employeeId);
    if (!attByEmp.has(k)) attByEmp.set(k, []);
    attByEmp.get(k).push(rec);
  }

  const run =
    existing ||
    (await PayrollRun.create({
      workspaceId,
      month,
      year,
      status: 'draft',
      generatedBy: {
        userId: String(user?._id || user?.id || ''),
        name: user?.name || '',
      },
    }));

  let totalGrossPay = 0;
  let totalDeductions = 0;
  let totalNetPay = 0;

  const payslipOps = [];
  for (const emp of employees) {
    const recs = attByEmp.get(String(emp._id)) || [];
    let presentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let absentDays = 0;
    let holidayDays = 0;

    for (const r of recs) {
      if (r.status === 'present' || r.status === 'late') presentDays += 1;
      else if (r.status === 'half_day') halfDays += 1;
      else if (r.status === 'on_leave') leaveDays += 1;
      else if (r.status === 'absent') absentDays += 1;
      else if (r.status === 'holiday' || r.status === 'weekend') holidayDays += 1;
    }

    // If no attendance marked at all yet, assume full month payable; otherwise prorate by attendance
    const payableDays =
      recs.length === 0
        ? totalMonthDays
        : Math.max(0, totalMonthDays - absentDays - halfDays * 0.5);

    const ratio = totalMonthDays > 0 ? payableDays / totalMonthDays : 1;
    const basic = Math.round((emp.salaryStructure?.basic || 0) * ratio);
    const hra = Math.round((emp.salaryStructure?.hra || 0) * ratio);
    const allowances = Math.round((emp.salaryStructure?.allowances || 0) * ratio);
    const grossPay = basic + hra + allowances;
    const deductions = Math.round(emp.salaryStructure?.deductions || 0);
    const netPay = Math.max(0, grossPay - deductions);

    totalGrossPay += grossPay;
    totalDeductions += deductions;
    totalNetPay += netPay;

    payslipOps.push({
      updateOne: {
        filter: { payrollRunId: run._id, employeeId: emp._id },
        update: {
          $set: {
            workspaceId,
            month,
            year,
            workingDays: totalMonthDays,
            presentDays,
            halfDays,
            leaveDays,
            absentDays,
            holidayDays,
            payableDays,
            basic,
            hra,
            allowances,
            grossPay,
            deductions,
            netPay,
            status: 'draft',
          },
        },
        upsert: true,
      },
    });
  }

  if (payslipOps.length > 0) {
    await Payslip.bulkWrite(payslipOps);
  }

  run.totalEmployees = employees.length;
  run.totalGrossPay = totalGrossPay;
  run.totalDeductions = totalDeductions;
  run.totalNetPay = totalNetPay;
  await run.save();

  return run;
}

async function getRunPayslips(workspaceId, runId) {
  const run = await PayrollRun.findOne({ _id: runId, workspaceId }).lean();
  if (!run) throw new ApiError(404, 'Payroll run not found');

  const payslips = await Payslip.find({ workspaceId, payrollRunId: runId })
    .populate('employeeId', 'employeeCode firstName lastName designation departmentId')
    .sort({ createdAt: 1 })
    .lean();

  return { run, payslips };
}

async function updatePayrollStatus(workspaceId, runId, status) {
  if (!['draft', 'locked', 'paid'].includes(status)) {
    throw new ApiError(400, 'Invalid payroll status');
  }
  const run = await PayrollRun.findOne({ _id: runId, workspaceId });
  if (!run) throw new ApiError(404, 'Payroll run not found');

  run.status = status;
  if (status === 'locked') run.lockedAt = new Date();
  if (status === 'paid') run.paidAt = new Date();
  await run.save();
  await Payslip.updateMany({ payrollRunId: run._id }, { $set: { status } });

  return run;
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invPayroll = (fn) => withInvalidation(fn, { prefixes: ['payroll:', 'salary:'] });

module.exports = {
  listPayrollRuns: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `payroll:runs:${wsId}:${cache.hashQuery(args[1])}`,
      () => listPayrollRuns(...args),
      60
    );
  },
  generatePayrollRun: invPayroll(generatePayrollRun),
  getRunPayslips: (...args) => {
    const wsId = String(args[0] || 'default');
    const runId = String(args[1] || '');
    return getHrmsCache().getOrSet(
      `payroll:payslips:${wsId}:${runId}`,
      () => getRunPayslips(...args),
      60
    );
  },
  updatePayrollStatus: invPayroll(updatePayrollStatus),
};
