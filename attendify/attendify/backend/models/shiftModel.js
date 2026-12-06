const { query } = require('../config/db');

module.exports = {
  findAll: () =>
    query(`SELECT s.id, s.name, s.start_time, s.end_time, COUNT(e.id) AS employee_count
           FROM shifts s LEFT JOIN employees e ON e.shift_id = s.id
           GROUP BY s.id, s.name, s.start_time, s.end_time ORDER BY s.start_time`),
  findById: async (id) => (await query('SELECT * FROM shifts WHERE id = ?', [id]))[0],
  create: (s) => query('INSERT INTO shifts (name, start_time, end_time) VALUES (?, ?, ?)', [s.name, s.start_time, s.end_time]),
  update: (id, s) =>
    query('UPDATE shifts SET name = ?, start_time = ?, end_time = ? WHERE id = ?', [s.name, s.start_time, s.end_time, id]),
  remove: (id) => query('DELETE FROM shifts WHERE id = ?', [id]),
  assign: (shiftId, employeeIds) =>
    query(`UPDATE employees SET shift_id = ? WHERE id IN (${employeeIds.map(() => '?').join(', ')})`, [shiftId, ...employeeIds]),
};
