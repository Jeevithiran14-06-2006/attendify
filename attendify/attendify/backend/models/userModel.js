const { query } = require('../config/db');

module.exports = {
  count: async () => Number((await query('SELECT COUNT(*) AS total FROM users'))[0].total),
  findByEmail: async (email) => (await query('SELECT * FROM users WHERE email = ?', [email]))[0],
  findById: async (id) => (await query('SELECT * FROM users WHERE id = ?', [id]))[0],
  create: ({ name, email, passwordHash }) =>
    query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, passwordHash]),
  updateProfile: (id, { name, email }) => query('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, id]),
  updatePassword: (id, passwordHash) =>
    query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, id]),
};
