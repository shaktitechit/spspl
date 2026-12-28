/**
 * Determines whether a YYYY-MM-DD date is a weekly off for an employee
 * based on AttendanceSettings.weeklyOffTemplates (including alternate Saturday rules)
 * and the employee's effective shift.weeklyOffDays.
 */
function resolveWeeklyOffTemplate(employee, settings) {
  const templates = Array.isArray(settings?.weeklyOffTemplates)
    ? settings.weeklyOffTemplates
    : [];
  if (templates.length === 0) return null;

  let weeklyOffTplId = '';
  if (employee?.attendanceTemplateId && Array.isArray(settings?.attendanceTemplates)) {
    const attTpl = settings.attendanceTemplates.find(
      (t) => String(t._id) === String(employee.attendanceTemplateId)
    );
    if (attTpl?.weeklyOffTemplateId) {
      weeklyOffTplId = String(attTpl.weeklyOffTemplateId);
    }
  }

  if (weeklyOffTplId) {
    const matched = templates.find((w) => String(w._id) === weeklyOffTplId);
    if (matched) return matched;
  }

  return templates.find((w) => w.isDefault) || templates[0] || null;
}

function isAlternateSaturdayOff(dateStr, rule) {
  if (!rule || rule === 'none') return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (d.getUTCDay() !== 6) return false;
  const nth = Math.floor((d.getUTCDate() - 1) / 7) + 1;
  if (rule === '2nd_4th') return nth === 2 || nth === 4;
  if (rule === 'odd') return nth % 2 === 1;
  if (rule === 'even') return nth % 2 === 0;
  return false;
}

function isWeeklyOffDate(dateStr, { employee, settings, shift } = {}) {
  const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();

  const tpl = resolveWeeklyOffTemplate(employee, settings);
  if (tpl) {
    if (Array.isArray(tpl.offDays) && tpl.offDays.includes(dayOfWeek)) {
      return true;
    }
    if (isAlternateSaturdayOff(dateStr, tpl.alternateSaturdayRule)) {
      return true;
    }
  }

  if (Array.isArray(shift?.weeklyOffDays) && shift.weeklyOffDays.includes(dayOfWeek)) {
    return true;
  }

  return false;
}

module.exports = {
  resolveWeeklyOffTemplate,
  isWeeklyOffDate,
};
