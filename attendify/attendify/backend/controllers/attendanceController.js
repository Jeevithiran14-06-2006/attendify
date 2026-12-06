const { transaction } = require('../config/db');
const attendance = require('../models/attendanceModel');
const employees = require('../models/employeeModel');
const shifts = require('../models/shiftModel');
const leaves = require('../models/leaveModel');
const settings = require('../models/settingsModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { evaluateAttendance } = require('../utils/attendance');
const { today } = require('../utils/dates');

const rules = {
  employee_id: { type: 'id', required: true },
  status: { required: true, oneOf: ['present', 'absent', 'half_day', 'leave'] },
  check_in: { type: 'time' },
  check_out: { type: 'time' },
  notes: { type: 'string', max: 255 },
};

function readDate(value) {
  const { date } = validate({ date: value }, { date: { type: 'date', required: true } });
  if (date > today()) throw new ApiError(400, 'Attendance cannot be marked for a future date');
  return date;
}

/** Validate one entry, apply the attendance rules and keep leave records in step. */
async function prepare(input, date, config, userId, connection) {
  const entry = validate(input, rules);
  const employee = await employees.findById(entry.employee_id);
  if (!employee) throw new ApiError(404, 'Employee not found');
  if (date < employee.joining_date) throw new ApiError(400, `${employee.full_name} had not joined on ${date}`);

  // Editing an old record keeps the shift it was originally marked against
  const existing = await attendance.find(employee.id, date, connection);
  if (!existing && employee.status !== 'active') throw new ApiError(400, `${employee.full_name} is inactive`);
  const shiftId = existing?.shift_id || employee.shift_id;
  const shift = await shifts.findById(shiftId);

  const result = evaluateAttendance(
    { status: entry.status, checkIn: entry.check_in, checkOut: entry.check_out },
    shift.start_time,
    config,
  );

  if (result.status === 'leave') await leaves.approveFromRegister(employee.id, date, userId, connection);
  else await leaves.removeRegisterLeave(employee.id, date, connection);

  return { ...result, employee_id: employee.id, attendance_date: date, shift_id: shiftId, notes: entry.notes };
}

exports.register = asyncHandler(async (req, res) => {
  const date = readDate(req.query.date || today());
  const { weekly_off_days } = await settings.get();
  res.json({ date, weekly_off_days, data: await attendance.register(date) });
});

/** Bulk save from the register screen: all rows succeed or none do. */
exports.saveRegister = asyncHandler(async (req, res) => {
  const date = readDate(req.body.date);
  const { records } = req.body;
  if (!Array.isArray(records) || !records.length) throw new ApiError(400, 'There is nothing to save');
  const ids = records.map((r) => Number(r.employee_id));
  if (new Set(ids).size !== ids.length) throw new ApiError(409, 'The same employee appears twice');
  const config = await settings.get();

  await transaction(async (connection) => {
    for (const input of records) {
      await attendance.upsert(await prepare(input, date, config, req.user.id, connection), connection);
    }
  });
  res.json({ message: `Attendance saved for ${records.length} employee(s)` });
});

/** Create a single record. A duplicate employee + date returns 409. */
exports.create = asyncHandler(async (req, res) => {
  const date = readDate(req.body.attendance_date);
  const config = await settings.get();
  const result = await transaction(async (connection) =>
    attendance.insert(await prepare(req.body, date, config, req.user.id, connection), connection),
  );
  res.status(201).json({ message: 'Attendance recorded', id: result.insertId });
});

async function findOrFail(id) {
  const record = await attendance.findById(id);
  if (!record) throw new ApiError(404, 'Attendance record not found');
  return record;
}

exports.update = asyncHandler(async (req, res) => {
  const record = await findOrFail(req.params.id);
  const config = await settings.get();
  await transaction(async (connection) => {
    const input = { ...req.body, employee_id: record.employee_id };
    await attendance.upsert(await prepare(input, record.attendance_date, config, req.user.id, connection), connection);
  });
  res.json({ message: 'Attendance updated' });
});

exports.remove = asyncHandler(async (req, res) => {
  const record = await findOrFail(req.params.id);
  await transaction(async (connection) => {
    await leaves.removeRegisterLeave(record.employee_id, record.attendance_date, connection);
    await attendance.remove(record.id, connection);
  });
  res.json({ message: 'Attendance record deleted' });
});
