const { query } = require('../config/db');

module.exports = {
  findAll: () =>
    query(`SELECT l.*, e.full_name, e.employee_code FROM leave_requests l
           JOIN employees e ON e.id = l.employee_id ORDER BY l.created_at DESC, l.id DESC`),
  findById: async (id) => (await query('SELECT * FROM leave_requests WHERE id = ?', [id]))[0],
  findOverlap: async (employeeId, start, end, connection) =>
    (await query(
      `SELECT * FROM leave_requests WHERE employee_id = ? AND status <> 'rejected' AND start_date <= ? AND end_date >= ? LIMIT 1`,
      [employeeId, end, start],
      connection,
    ))[0],
  create: (l, connection) =>
    query(
      'INSERT INTO leave_requests (employee_id, start_date, end_date, reason, status, source, reviewed_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [l.employee_id, l.start_date, l.end_date, l.reason, l.status || 'pending', l.source || 'request', l.reviewed_by || null],
      connection,
    ),
  setStatus: (id, status, userId, connection) =>
    query('UPDATE leave_requests SET status = ?, reviewed_by = ? WHERE id = ?', [status, userId, id], connection),
  remove: (id, connection) => query('DELETE FROM leave_requests WHERE id = ?', [id], connection),
  /** Approve a one-day leave marked directly in the register, unless one already covers it. */
  async approveFromRegister(employeeId, date, userId, connection) {
    const existing = await this.findOverlap(employeeId, date, date, connection);
    if (!existing) {
      await this.create(
        { employee_id: employeeId, start_date: date, end_date: date, reason: 'Marked in attendance register', status: 'approved', source: 'register', reviewed_by: userId },
        connection,
      );
    } else if (existing.status === 'pending') {
      await this.setStatus(existing.id, 'approved', userId, connection);
    }
  },
  removeRegisterLeave: (employeeId, date, connection) =>
    query("DELETE FROM leave_requests WHERE employee_id = ? AND start_date = ? AND end_date = ? AND source = 'register'", [employeeId, date, date], connection),
  /** Remove the attendance rows that an approved leave produced. */
  clearAttendance: (leave, connection) =>
    query("DELETE FROM attendance WHERE employee_id = ? AND status = 'leave' AND attendance_date BETWEEN ? AND ?", [leave.employee_id, leave.start_date, leave.end_date], connection),
};
