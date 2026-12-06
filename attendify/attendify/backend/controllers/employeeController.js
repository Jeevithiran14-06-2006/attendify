const employees = require('../models/employeeModel');
const attendance = require('../models/attendanceModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { attendancePercentage } = require('../utils/attendance');
const { today } = require('../utils/dates');

const rules = {
  full_name: { type: 'string', required: true, max: 120 },
  email: { type: 'email', required: true, max: 150 },
  phone: { type: 'phone', required: true },
  department_id: { type: 'id', required: true },
  designation: { type: 'string', required: true, max: 100 },
  joining_date: { type: 'date', required: true },
  shift_id: { type: 'id', required: true },
  status: { required: true, oneOf: ['active', 'inactive'] },
};

async function findOrFail(id) {
  const employee = await employees.findById(id);
  if (!employee) throw new ApiError(404, 'Employee not found');
  return employee;
}

exports.list = asyncHandler(async (req, res) => {
  if (req.query.all === 'true') return res.json({ data: await employees.findAll(req.query) });
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 100);
  const { rows, total } = await employees.findPage(req.query, page, limit);
  res.json({ data: rows, pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) } });
});

exports.get = asyncHandler(async (req, res) => {
  const employee = await findOrFail(req.params.id);
  const criteria = { from: '1000-01-01', to: today(), employee_id: employee.id };
  const summary = await attendance.summary(criteria);
  const history = await attendance.history(criteria);
  res.json({ data: { ...employee, summary: { ...summary, percentage: attendancePercentage(summary) }, recent: history.slice(0, 10) } });
});

exports.create = asyncHandler(async (req, res) => {
  const id = await employees.create(validate(req.body, rules));
  res.status(201).json({ message: 'Employee added', data: await employees.findById(id) });
});

exports.update = asyncHandler(async (req, res) => {
  await findOrFail(req.params.id);
  await employees.update(req.params.id, validate(req.body, rules));
  res.json({ message: 'Employee updated', data: await employees.findById(req.params.id) });
});

exports.remove = asyncHandler(async (req, res) => {
  await findOrFail(req.params.id);
  await employees.remove(req.params.id);
  res.json({ message: 'Employee deleted' });
});
