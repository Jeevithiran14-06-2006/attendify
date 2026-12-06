const test = require('node:test');
const assert = require('node:assert');
const { evaluateAttendance, attendancePercentage, workedMinutes } = require('../utils/attendance');

const config = { grace_minutes: 10, half_day_hours: 4 };

test('check-in within the grace period is not late', () => {
  assert.equal(evaluateAttendance({ status: 'present', checkIn: '09:10' }, '09:00:00', config).is_late, false);
});

test('check-in after the grace period is late', () => {
  const r = evaluateAttendance({ status: 'present', checkIn: '09:11' }, '09:00:00', config);
  assert.equal(r.is_late, true);
  assert.equal(r.late_minutes, 11);
});

test('night shift: early arrival and after-midnight arrival', () => {
  assert.equal(evaluateAttendance({ status: 'present', checkIn: '21:50' }, '22:00', config).is_late, false);
  assert.equal(evaluateAttendance({ status: 'present', checkIn: '00:30' }, '22:00', config).late_minutes, 150);
  assert.equal(workedMinutes('22:00', '07:00'), 540);
});

test('short working day becomes half day', () => {
  const r = evaluateAttendance({ status: 'present', checkIn: '09:00', checkOut: '12:00' }, '09:00', config);
  assert.equal(r.status, 'half_day');
});

test('absent clears times', () => {
  const r = evaluateAttendance({ status: 'absent', checkIn: '09:30' }, '09:00', config);
  assert.equal(r.check_in, null);
  assert.equal(r.is_late, false);
});

test('percentage excludes leave and counts half days as 0.5', () => {
  assert.equal(attendancePercentage({ present: 8, absent: 1, half_day: 1, leave: 5 }), 85);
  assert.equal(attendancePercentage({ leave: 3 }), 0);
});
