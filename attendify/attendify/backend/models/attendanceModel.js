const { query } = require('../config/db');

const COUNTS = `
  COALESCE(SUM(a.status = 'present'), 0)  AS present,
  COALESCE(SUM(a.status = 'absent'), 0)   AS absent,
  COALESCE(SUM(a.status = 'half_day'), 0) AS half_day,
  COALESCE(SUM(a.status = 'leave'), 0)    AS \`leave\`,
  COALESCE(SUM(a.is_late), 0)             AS late`;

const COLUMNS = 'employee_id, attendance_date, shift_id, status, check_in, check_out, is_late, late_minutes, notes';
const PLACEHOLDERS = Array(9).fill('?').join(', ');
const values = (r) => [r.employee_id, r.attendance_date, r.shift_id, r.status, r.check_in, r.check_out, Boolean(r.is_late), r.late_minutes || 0, r.notes || null];

function filters({ from, to, employee_id, department_id, status, search }) {
  const where = ['a.attendance_date BETWEEN ? AND ?'];
  const params = [from, to];
  if (employee_id) { where.push('a.employee_id = ?'); params.push(employee_id); }
  if (department_id) { where.push('e.department_id = ?'); params.push(department_id); }
  if (status) { where.push('a.status = ?'); params.push(status); }
  if (search) {
    where.push('(e.full_name LIKE ? OR e.employee_code LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  return { clause: where.join(' AND '), params };
}

const FROM = `FROM attendance a
  JOIN employees e ON e.id = a.employee_id
  JOIN departments d ON d.id = e.department_id`;

module.exports = {
  /** Every employee who should appear on the register for a date, with their record if any. */
  register: (date) =>
    query(
      `SELECT e.id AS employee_id, e.employee_code, e.full_name, e.department_id, d.name AS department_name,
              s.name AS shift_name, s.start_time, s.end_time,
              a.id, a.status, a.check_in, a.check_out, a.is_late, a.late_minutes, a.notes,
              EXISTS(SELECT 1 FROM leave_requests l WHERE l.employee_id = e.id AND l.status = 'approved'
                     AND ? BETWEEN l.start_date AND l.end_date) AS on_approved_leave
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       JOIN shifts s ON s.id = e.shift_id
       LEFT JOIN attendance a ON a.employee_id = e.id AND a.attendance_date = ?
       WHERE a.id IS NOT NULL OR (e.status = 'active' AND e.joining_date <= ?)
       ORDER BY e.full_name`,
      [date, date, date],
    ),
  findById: async (id) => (await query('SELECT * FROM attendance WHERE id = ?', [id]))[0],
  find: async (employeeId, date, connection) =>
    (await query('SELECT * FROM attendance WHERE employee_id = ? AND attendance_date = ?', [employeeId, date], connection))[0],
  /** Plain insert: the unique key rejects duplicates (reported as HTTP 409). */
  insert: (record, connection) => query(`INSERT INTO attendance (${COLUMNS}) VALUES (${PLACEHOLDERS})`, values(record), connection),
  /** Insert, or edit the existing row for the same employee and date. */
  upsert: (record, connection) =>
    query(
      `INSERT INTO attendance (${COLUMNS}) VALUES (${PLACEHOLDERS})
       ON DUPLICATE KEY UPDATE shift_id = VALUES(shift_id), status = VALUES(status), check_in = VALUES(check_in),
         check_out = VALUES(check_out), is_late = VALUES(is_late), late_minutes = VALUES(late_minutes), notes = VALUES(notes)`,
      values(record),
      connection,
    ),
  remove: (id, connection) => query('DELETE FROM attendance WHERE id = ?', [id], connection),
  history(criteria) {
    const { clause, params } = filters(criteria);
    return query(
      `SELECT a.*, e.employee_code, e.full_name, d.name AS department_name ${FROM}
       WHERE ${clause} ORDER BY a.attendance_date DESC, e.full_name`,
      params,
    );
  },
  summary: async (criteria) => {
    const { clause, params } = filters(criteria);
    return (await query(`SELECT ${COUNTS} ${FROM} WHERE ${clause}`, params))[0];
  },
  /** groupBy is chosen from this fixed list, never from user text. */
  grouped(groupBy, criteria) {
    const groups = {
      date: { select: 'a.attendance_date AS date', by: 'a.attendance_date', order: 'a.attendance_date' },
      month: { select: "DATE_FORMAT(a.attendance_date, '%Y-%m') AS month", by: 'month', order: 'month' },
      employee: {
        select: 'e.id AS employee_id, e.employee_code, e.full_name, d.name AS department_name',
        by: 'e.id, e.employee_code, e.full_name, d.name',
        order: 'e.full_name',
      },
      department: { select: 'd.name AS department_name', by: 'd.name', order: 'd.name' },
    };
    const group = groups[groupBy];
    const { clause, params } = filters(criteria);
    return query(`SELECT ${group.select}, ${COUNTS} ${FROM} WHERE ${clause} GROUP BY ${group.by} ORDER BY ${group.order}`, params);
  },
  recent: (limit) =>
    query(
      `SELECT a.id, a.status, a.is_late, a.attendance_date, a.check_in, a.updated_at, e.full_name, d.name AS department_name
       ${FROM} ORDER BY a.updated_at DESC, a.id DESC LIMIT ?`,
      [limit],
    ),
};
