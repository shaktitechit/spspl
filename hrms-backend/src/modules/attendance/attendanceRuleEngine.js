function parseTimeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const parts = hhmm.split(':').map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
}

function computeMinutes(startHHmm, endHHmm) {
  const s = parseTimeToMinutes(startHHmm);
  const e = parseTimeToMinutes(endHHmm);
  if (s === null || e === null) return 0;
  let diff = e - s;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Evaluates all attendance automation rules (Punctuality & Cutoff, Breaks, Overtime & Fine Rates)
 * for a set of punches, breaks, shift, and workspace AttendanceSettings.
 */
function evaluateAttendanceRules({
  punches = [],
  breaks = [],
  checkIn = null,
  checkOut = null,
  shift = null,
  settings = null,
  explicitStatus = null,
  autoEvaluate = true,
}) {
  const auto = settings?.automationRules || {};
  const ov = shift?.ruleOverrides || {};
  const fineRules = settings?.fineRules || {};
  const otRules = settings?.overtimeRules || {};

  const validPunches = Array.isArray(punches)
    ? punches.filter((p) => p && p.checkIn)
    : [];
  if (validPunches.length === 0 && checkIn) {
    validPunches.push({ checkIn, checkOut: checkOut || null });
  }

  const validBreaks = Array.isArray(breaks)
    ? breaks.filter((b) => b && b.startTime)
    : [];

  let grossMinutes = 0;
  for (const p of validPunches) {
    if (p.checkIn && p.checkOut) {
      grossMinutes += computeMinutes(p.checkIn, p.checkOut);
    }
  }

  let breakMinutes = 0;
  for (const b of validBreaks) {
    if (b.startTime && b.endTime) {
      breakMinutes += computeMinutes(b.startTime, b.endTime);
    }
  }

  const firstCheckIn = validPunches.length > 0 ? validPunches[0].checkIn : checkIn || null;
  const lastPunchWithOut = [...validPunches].reverse().find((p) => p.checkOut);
  const lastCheckOut = lastPunchWithOut ? lastPunchWithOut.checkOut : checkOut || null;

  // 1. Breaks rule
  const trackBreaks = auto.trackBreaks === true;
  const maxBreakMinutes = Number(ov.maxBreakMinutes ?? auto.maxBreakMinutes ?? 60);
  const workMinutes = Math.max(0, grossMinutes - (trackBreaks ? breakMinutes : 0));
  const excessBreakMinutes = trackBreaks ? Math.max(0, breakMinutes - maxBreakMinutes) : 0;

  // 2. Shift & Short-hours thresholds
  const fullDay = Number(shift?.fullDayMinutes ?? 480);
  const halfDayThreshold = Number(
    ov.halfDayThresholdMinutes ?? auto.halfDayThresholdMinutes ?? shift?.halfDayMinutes ?? 240
  );
  const autoHalfDayOnShortHours = auto.autoHalfDayOnShortHours === true;

  // 3. Punctuality: Late Entry
  const trackLateEntry = auto.trackLateEntry !== false;
  const lateGrace = Number(
    ov.lateGraceMinutes ?? shift?.graceMinutes ?? auto.lateGraceMinutes ?? 15
  );
  const inMins = parseTimeToMinutes(firstCheckIn);
  const startMins = parseTimeToMinutes(shift?.startTime);
  let lateMinutes = 0;
  if (trackLateEntry && inMins !== null && startMins !== null && inMins > startMins + lateGrace) {
    lateMinutes = inMins - startMins;
  }

  // 4. Punctuality: Early Out
  const trackEarlyOut = auto.trackEarlyOut !== false;
  const earlyOutGrace = Number(ov.earlyOutGraceMinutes ?? auto.earlyOutGraceMinutes ?? 15);
  const outMins = parseTimeToMinutes(lastCheckOut);
  const endMins = parseTimeToMinutes(shift?.endTime);
  let earlyOutMinutes = 0;
  if (trackEarlyOut && outMins !== null && endMins !== null && outMins < endMins - earlyOutGrace) {
    earlyOutMinutes = endMins - outMins;
  }

  // 5. Overtime & OT Amount
  const trackOvertime = auto.trackOvertime !== false;
  const otThreshold = Number(ov.overtimeThresholdMinutes ?? auto.overtimeThresholdMinutes ?? 30);
  let rawOvertime = workMinutes > fullDay ? workMinutes - fullDay : 0;
  if (auto.trackEarlyOvertime === true && inMins !== null && startMins !== null && inMins < startMins) {
    rawOvertime += startMins - inMins;
  }
  const overtimeMinutes = trackOvertime && rawOvertime >= otThreshold ? rawOvertime : 0;
  const otPerMin = Number(otRules.perMinuteRate ?? 0);
  const otMultiplier = Number(otRules.multiplier ?? 1.5);
  const overtimeAmount =
    overtimeMinutes > 0 && otPerMin > 0 ? round2(overtimeMinutes * otPerMin * otMultiplier) : 0;

  // 6. Late Fine Rates
  const fineMinutes = lateMinutes > 0 ? lateMinutes : 0;
  const finePerMin = Number(fineRules.perMinuteRate ?? 0);
  const fixedLateFine = Number(fineRules.fixedLateFine ?? 0);
  const fineAmount =
    fineMinutes > 0 && (fixedLateFine > 0 || finePerMin > 0)
      ? round2(fixedLateFine + fineMinutes * finePerMin)
      : 0;
  const fineReason = fineAmount > 0 ? `Auto late fine (${fineMinutes}m late)` : '';

  // 7. Status resolution
  let status = explicitStatus || 'present';
  if (autoEvaluate && firstCheckIn) {
    if (lastCheckOut && workMinutes > 0 && workMinutes < halfDayThreshold) {
      status = autoHalfDayOnShortHours ? 'half_day' : 'absent';
    } else if (lastCheckOut && autoHalfDayOnShortHours && workMinutes > 0 && workMinutes < fullDay) {
      status = 'half_day';
    } else if (lateMinutes > 0) {
      status = 'late';
    } else {
      status = 'present';
    }
  }

  return {
    status,
    firstCheckIn,
    lastCheckOut,
    punches: validPunches,
    breaks: validBreaks,
    breakMinutes,
    excessBreakMinutes,
    workMinutes,
    lateMinutes,
    earlyOutMinutes,
    overtimeMinutes,
    overtimeAmount,
    fineMinutes,
    fineAmount,
    fineReason,
  };
}

module.exports = {
  parseTimeToMinutes,
  computeMinutes,
  evaluateAttendanceRules,
};
