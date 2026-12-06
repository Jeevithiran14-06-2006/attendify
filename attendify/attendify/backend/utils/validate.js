const { ApiError } = require('./errors');

const isDate = (v) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

const checks = {
  string: (v) => typeof v === 'string',
  email: (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  phone: (v) => typeof v === 'string' && /^\+?[0-9 \-]{7,20}$/.test(v),
  date: (v) => typeof v === 'string' && isDate(v),
  time: (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v),
  id: (v) => Number.isInteger(Number(v)) && Number(v) > 0,
  number: (v) => v !== '' && Number.isFinite(Number(v)),
};

/**
 * validate(body, { email: { type: 'email', required: true, max: 150 } })
 * Returns only the declared fields, trimmed. Throws 400 listing every problem.
 */
function validate(data = {}, rules) {
  const clean = {};
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    let value = data[field];
    if (typeof value === 'string' && !rule.raw) value = value.trim();
    if (value === undefined || value === null || value === '') {
      if (rule.required) errors[field] = 'This field is required';
      clean[field] = null;
      continue;
    }
    if (rule.type && !checks[rule.type](value)) errors[field] = `Invalid ${rule.type}`;
    else if (rule.oneOf && !rule.oneOf.includes(value)) errors[field] = `Must be one of: ${rule.oneOf.join(', ')}`;
    else if (rule.max && String(value).length > rule.max) errors[field] = `Maximum ${rule.max} characters`;
    else if (rule.minLength && String(value).length < rule.minLength) errors[field] = `Minimum ${rule.minLength} characters`;
    clean[field] = rule.type === 'id' || rule.type === 'number' ? Number(value) : value;
  }
  if (Object.keys(errors).length) {
    const [field, message] = Object.entries(errors)[0];
    throw new ApiError(400, `${field.replace(/_/g, ' ')}: ${message}`, errors);
  }
  return clean;
}

module.exports = { validate };
