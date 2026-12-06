// Pure attendance rules (no database), covered by tests/attendance.test.js

const toMinutes = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Minutes after shift start (negative = early). Works across midnight. */
function minutesAfterStart(checkIn, shiftStart) {
  let diff = (toMinutes(checkIn) - toMinutes(shiftStart) + 1440) % 1440;
  if (diff > 720) diff -= 1440;
  return diff;
}

const workedMinutes = (checkIn, checkOut) => (toMinutes(checkOut) - toMinutes(checkIn) + 1440) % 1440;

/**
 * Turn what the admin entered into what gets stored.
 * - absent / leave never keep times
 * - late: check-in later than shift start + grace period
 * - present with fewer worked hours than the threshold becomes half_day
 */
function evaluateAttendance({ status, checkIn, checkOut }, shiftStart, { grace_minutes, half_day_hours }) {
  if (status === 'absent' || status === 'leave') {
    return { status, check_in: null, check_out: null, is_late: false, late_minutes: 0 };
  }
  let finalStatus = status;
  let lateMinutes = 0;
  if (checkIn && shiftStart) {
    const diff = minutesAfterStart(checkIn, shiftStart);
    if (diff > grace_minutes) lateMinutes = diff;
  }
  if (finalStatus === 'present' && checkIn && checkOut && workedMinutes(checkIn, checkOut) < half_day_hours * 60) {
    finalStatus = 'half_day';
  }
  return {
    status: finalStatus,
    check_in: checkIn || null,
    check_out: checkOut || null,
    is_late: lateMinutes > 0,
    late_minutes: lateMinutes,
  };
}

/**
 * Attendance % = (present + 0.5 * half_day) / (present + absent + half_day) * 100
 * Approved leave days are excluded from eligible days. Returns 0 if none.
 */
function attendancePercentage({ present = 0, absent = 0, half_day = 0 }) {
  const eligible = Number(present) + Number(absent) + Number(half_day);
  if (!eligible) return 0;
  return Math.round(((Number(present) + Number(half_day) * 0.5) / eligible) * 1000) / 10;
}

module.exports = { minutesAfterStart, workedMinutes, evaluateAttendance, attendancePercentage };
