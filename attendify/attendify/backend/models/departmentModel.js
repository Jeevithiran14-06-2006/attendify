const { query } = require('../config/db');

module.exports = {
  findAll: () =>
    query(`SELECT d.id, d.name, COUNT(e.id) AS employee_count
           FROM departments d LEFT JOIN employees e ON e.department_id = d.id
           GROUP BY d.id, d.name ORDER BY d.name`),
  create: (name) => query('INSERT INTO departments (name) VALUES (?)', [name]),
  update: (id, name) => query('UPDATE departments SET name = ? WHERE id = ?', [name, id]),
  remove: (id) => query('DELETE FROM departments WHERE id = ?', [id]),
};
