const settings = require('../models/settingsModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

exports.get = asyncHandler(async (req, res) => res.json({ data: await settings.get() }));

exports.updateCompany = asyncHandler(async (req, res) => {
  const data = validate(req.body, {
    company_name: { type: 'string', required: true, max: 120 },
    company_email: { type: 'email', max: 150 },
    company_phone: { type: 'phone' },
    company_address: { type: 'string', max: 255 },
  });
  for (const key of Object.keys(data)) data[key] = data[key] ?? '';
  await settings.update(data);
  res.json({ message: 'Company information saved' });
});

exports.updateAttendance = asyncHandler(async (req, res) => {
  const data = validate(req.body, {
    grace_minutes: { type: 'number', required: true },
    half_day_hours: { type: 'number', required: true },
    weekly_off_days: { type: 'string', max: 20 },
  });
  if (!Number.isInteger(data.grace_minutes) || data.grace_minutes < 0 || data.grace_minutes > 180) {
    throw new ApiError(400, 'Grace period must be a whole number from 0 to 180 minutes');
  }
  if (data.half_day_hours < 1 || data.half_day_hours > 12) throw new ApiError(400, 'Half-day hours must be from 1 to 12');
  data.weekly_off_days = data.weekly_off_days || '';
  if (!/^([0-6](,[0-6])*)?$/.test(data.weekly_off_days)) throw new ApiError(400, 'Invalid weekly off days');
  await settings.update(data);
  res.json({ message: 'Attendance settings saved' });
});
