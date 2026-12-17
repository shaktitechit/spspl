const asyncHandler = require('../../utils/asyncHandler');
const directoryService = require('./directory.service');

exports.listAuthUsers = asyncHandler(async (req, res) => {
  const { search, department, activeOnly } = req.query;
  let users = await directoryService.fetchAuthUsers(req);

  if (activeOnly !== 'false') {
    users = users.filter((u) => u.is_active !== false);
  }
  if (department && department !== 'all') {
    const deptNorm = String(department).trim().toLowerCase();
    users = users.filter((u) => String(u.department || '').trim().toLowerCase() === deptNorm);
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    users = users.filter(
      (u) =>
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.department || '').toLowerCase().includes(q)
    );
  }

  res.json({ success: true, data: users });
});

exports.listAuthDepartments = asyncHandler(async (req, res) => {
  let departments = await directoryService.fetchAuthDepartments(req);
  if (req.query.activeOnly !== 'false') {
    departments = departments.filter((d) => d.is_active !== false);
  }
  res.json({ success: true, data: departments });
});
