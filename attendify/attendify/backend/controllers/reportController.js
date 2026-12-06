const attendance = require('../models/attendanceModel');
const employees = require('../models/employeeModel');
const departments = require('../models/departmentModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { attendancePercentage } = require('../utils/attendance');
const { today, addDays, dateRange } = require('../utils/dates');

const withPercentage = (row) => ({ ...row, percentage: attendancePercentage(row) });
const toNumbers = (row) =>
  Object.fromEntries(['present', 'absent', 'half_day', 'leave', 'late'].map((k) => [k, Number(row?.[k] || 0)]));

exports.dashboard = asyncHandler(async (req, res) => {
  const now = today();
  const weekStart = addDays(now, -6);
  const [year, month] = now.split('-').map(Number);
  const monthStart = new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 10); // last 6 months

  const [active, todayRows, weekly, monthly, overall, departmentList, recent] = await Promise.all([
    employees.findAll({ status: 'active' }),
    attendance.summary({ from: now, to: now }),
    attendance.grouped('date', { from: weekStart, to: now }),
    attendance.grouped('month', { from: monthStart, to: now }),
    attendance.summary({ from: '1000-01-01', to: now }), // all recorded history
    departments.findAll(),
    attendance.recent(8),
  ]);

  const summary = toNumbers(todayRows);
  const register = await attendance.register(now);

  res.json({
    date: now,
    stats: {
      total_employees: active.length,
      ...summary,
      not_marked: register.filter((r) => !r.status).length,
      today_percentage: attendancePercentage(summary),
      overall_percentage: attendancePercentage(overall),
    },
    weekly: dateRange(weekStart, now).map((date) => {
      const row = weekly.find((w) => w.date === date);
      return { date, ...toNumbers(row) };
    }),
    monthly: monthly.map((row) => ({ month: row.month, ...toNumbers(row), percentage: attendancePercentage(row) })),
    departments: departmentList.map((d) => ({
      name: d.name,
      employees: active.filter((e) => e.department_id === d.id).length,
    })),
    recent,
  });
});

/** GET /reports?from&to&employee_id&department_id&status */
exports.report = asyncHandler(async (req, res) => {
  const filters = validate(req.query, {
    from: { type: 'date', required: true },
    to: { type: 'date', required: true },
    employee_id: { type: 'id' },
    department_id: { type: 'id' },
    status: { oneOf: ['present', 'absent', 'half_day', 'leave'] },
  });
  if (filters.to < filters.from) throw new ApiError(400, 'The end date must be on or after the start date');
  if (filters.to > addDays(filters.from, 366)) throw new ApiError(400, 'Choose a range of one year or less');

  const [summary, records, byEmployee, byDepartment, byDate] = await Promise.all([
    attendance.summary(filters),
    attendance.history(filters),
    attendance.grouped('employee', filters),
    attendance.grouped('department', filters),
    attendance.grouped('date', filters),
  ]);

  res.json({
    filters,
    summary: withPercentage(toNumbers(summary)),
    records,
    by_employee: byEmployee.map(withPercentage),
    by_department: byDepartment.map(withPercentage),
    by_date: byDate.map(withPercentage),
  });
});
