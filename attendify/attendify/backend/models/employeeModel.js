const { query, transaction } = require('../config/db');

const SELECT = `SELECT e.*, d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time
  FROM employees e
  JOIN departments d ON d.id = e.department_id
  JOIN shifts s ON s.id = e.shift_id`;

const FIELDS = ['full_name', 'email', 'phone', 'department_id', 'designation', 'joining_date', 'shift_id', 'status'];

function buildFilters({ search, department_id, status }) {
  const where = [];
  const params = [];
  if (search) {
    where.push('(e.full_name LIKE ? OR e.email LIKE ? OR e.employee_code LIKE ?)');
    params.push(...Array(3).fill(`%${search}%`));
  }
  if (department_id) { where.push('e.department_id = ?'); params.push(department_id); }
  if (status) { where.push('e.status = ?'); params.push(status); }
  return { clause: where.length ? ` WHERE ${where.join(' AND ')}` : '', params };
}

module.exports = {
  async findPage(filters, page, limit) {
    const { clause, params } = buildFilters(filters);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM employees e${clause}`, params);
    const rows = await query(`${SELECT}${clause} ORDER BY e.id LIMIT ? OFFSET ?`, [...params, limit, (page - 1) * limit]);
    return { rows, total };
  },
  findAll(filters = {}) {
    const { clause, params } = buildFilters(filters);
    return query(`${SELECT}${clause} ORDER BY e.full_name`, params);
  },
  findById: async (id) => (await query(`${SELECT} WHERE e.id = ?`, [id]))[0],
  create: (data) =>
    transaction(async (connection) => {
      // Insert with a temporary unique code, then derive EMP0001 from the auto id
      const temporary = `TMP-${require('crypto').randomUUID()}`;
      const result = await query(
        `INSERT INTO employees (employee_code, ${FIELDS.join(', ')}) VALUES (?, ${FIELDS.map(() => '?').join(', ')})`,
        [temporary, ...FIELDS.map((f) => data[f])],
        connection,
      );
      const code = `EMP${String(result.insertId).padStart(4, '0')}`;
      await query('UPDATE employees SET employee_code = ? WHERE id = ?', [code, result.insertId], connection);
      return result.insertId;
    }),
  update: (id, data) =>
    query(`UPDATE employees SET ${FIELDS.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`, [...FIELDS.map((f) => data[f]), id]),
  remove: (id) => query('DELETE FROM employees WHERE id = ?', [id]),
};
