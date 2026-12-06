const mysql = require('mysql2/promise');
const env = require('./env');

const pool = mysql.createPool({
  ...env.db,
  connectionLimit: 10,
  dateStrings: true, // keep DATE/TIME as plain strings: no timezone shifting
  decimalNumbers: true,
});

/** Run a parameterised query and return the rows (or result header). */
async function query(sql, params = [], connection = pool) {
  const [rows] = await connection.query(sql, params);
  return rows;
}

/** Run `work(connection)` inside a transaction. */
async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { pool, query, transaction };
