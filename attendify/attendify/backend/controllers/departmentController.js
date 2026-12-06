const departments = require('../models/departmentModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const rules = { name: { type: 'string', required: true, max: 80 } };
const ensureFound = (result) => {
  if (!result.affectedRows) throw new ApiError(404, 'Department not found');
};

exports.list = asyncHandler(async (req, res) => res.json({ data: await departments.findAll() }));

exports.create = asyncHandler(async (req, res) => {
  const result = await departments.create(validate(req.body, rules).name);
  res.status(201).json({ message: 'Department added', id: result.insertId });
});

exports.update = asyncHandler(async (req, res) => {
  ensureFound(await departments.update(req.params.id, validate(req.body, rules).name));
  res.json({ message: 'Department updated' });
});

exports.remove = asyncHandler(async (req, res) => {
  ensureFound(await departments.remove(req.params.id));
  res.json({ message: 'Department deleted' });
});
