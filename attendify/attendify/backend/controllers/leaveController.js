const { transaction } = require('../config/db');
const leaves = require('../models/leaveModel');
const attendance = require('../models/attendanceModel');
const employees = require('../models/employeeModel');
const settings = require('../models/settingsModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { dateRange, weekday, addDays } = require('../utils/dates');

async function findOrFail(id) {
  const leave = await leaves.findById(id);
  if (!leave) throw new ApiError(404, 'Leave request not found');
  return leave;
}

exports.list = asyncHandler(async (req, res) => res.json({ data: await leaves.findAll() }));

exports.create = asyncHandler(async (req, res) => {
  const data = validate(req.body, {
    employee_id: { type: 'id', required: true },
    start_date: { type: 'date', required: true },
    end_date: { type: 'date', required: true },
    reason: { type: 'string', required: true, max: 255 },
  });
  if (data.end_date < data.start_date) throw new ApiError(400, 'End date must be on or after start date');
  if (data.end_date > addDays(data.start_date, 89)) throw new ApiError(400, 'A request can cover at most 90 days');
  const employee = await employees.findById(data.employee_id);
  if (!employee) throw new ApiError(404, 'Employee not found');
  if (data.start_date < employee.joining_date) throw new ApiError(400, 'Leave cannot start before the joining date');
  if (await leaves.findOverlap(data.employee_id, data.start_date, data.end_date)) {
    throw new ApiError(409, 'This overlaps an existing leave request');
  }
  await leaves.create(data);
  res.status(201).json({ message: 'Leave request added' });
});

/** Approving writes "leave" attendance for each working day; rejecting removes it. */
exports.review = asyncHandler(async (req, res) => {
  const leave = await findOrFail(req.params.id);
  const { status } = validate(req.body, { status: { required: true, oneOf: ['approved', 'rejected'] } });
  const { weekly_off_days } = await settings.get();
  const offDays = weekly_off_days.split(',').filter(Boolean).map(Number);
  const employee = await employees.findById(leave.employee_id);

  await transaction(async (connection) => {
    await leaves.setStatus(leave.id, status, req.user.id, connection);
    if (status === 'rejected') return leaves.clearAttendance(leave, connection);
    for (const date of dateRange(leave.start_date, leave.end_date)) {
      if (offDays.includes(weekday(date))) continue;
      // Never overwrite a day that was already marked
      if (await attendance.find(leave.employee_id, date, connection)) continue;
      await attendance.insert(
        { employee_id: leave.employee_id, attendance_date: date, shift_id: employee.shift_id, status: 'leave', check_in: null, check_out: null, is_late: false, late_minutes: 0, notes: leave.reason },
        connection,
      );
    }
  });
  res.json({ message: `Leave ${status}` });
});

exports.remove = asyncHandler(async (req, res) => {
  const leave = await findOrFail(req.params.id);
  await transaction(async (connection) => {
    if (leave.status === 'approved') await leaves.clearAttendance(leave, connection);
    await leaves.remove(leave.id, connection);
  });
  res.json({ message: 'Leave request deleted' });
});
