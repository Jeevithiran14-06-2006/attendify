// Runs ../../database.sql using the credentials in backend/.env (resets all data).
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: process.env.ATTENDIFY_ENV_PATH || path.join(__dirname, '..', '.env') });

(async () => {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  try {
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'database.sql'), 'utf8');
    await connection.query(sql);
    console.log('Database initialised.');
  } finally {
    await connection.end();
  }
})().catch((error) => {
  console.error('Database initialisation failed:', error.message);
  process.exit(1);
});
