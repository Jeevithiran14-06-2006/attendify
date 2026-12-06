const shifts = require('../models/shiftModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const rules = {
  name: { type: 'string', required: true, max: 80 },
  start_time: { type: 'time', required: true },
  end_time: { type: 'time', required: true },
};

function readShift(body) {
  const shift = validate(body, rules);
  if (shift.start_time.slice(0, 5) === shift.end_time.slice(0, 5)) throw new ApiError(400, 'Start and end time cannot be the same');
  return shift;
}

async function findOrFail(id) {
  const shift = await shifts.findById(id);
  if (!shift) throw new ApiError(404, 'Shift not found');
  return shift;
}

exports.list = asyncHandler(async (req, res) => res.json({ data: await shifts.findAll() }));

exports.create = asyncHandler(async (req, res) => {
  const result = await shifts.create(readShift(req.body));
  res.status(201).json({ message: 'Shift created', id: result.insertId });
});

exports.update = asyncHandler(async (req, res) => {
  await findOrFail(req.params.id);
  await shifts.update(req.params.id, readShift(req.body));
  res.json({ message: 'Shift updated' });
});

exports.remove = asyncHandler(async (req, res) => {
  await findOrFail(req.params.id);
  await shifts.remove(req.params.id); // blocked by the foreign key while employees are assigned
  res.json({ message: 'Shift deleted' });
});

exports.assign = asyncHandler(async (req, res) => {
  await findOrFail(req.params.id);
  const ids = req.body.employee_ids;
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => Number.isInteger(id) && id > 0)) {
    throw new ApiError(400, 'Select at least one employee');
  }
  const result = await shifts.assign(req.params.id, ids);
  res.json({ message: `${result.affectedRows} employee(s) assigned` });
});
