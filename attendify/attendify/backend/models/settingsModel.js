const { query } = require('../config/db');

module.exports = {
  get: async () => (await query('SELECT * FROM settings WHERE id = 1'))[0],
  update(data) {
    const columns = Object.keys(data); // keys come from our validation rules, never from the client
    return query(`UPDATE settings SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = 1`, Object.values(data));
  },
};
