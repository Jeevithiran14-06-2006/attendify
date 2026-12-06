const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const env = require('./config/env');
const users = require('./models/userModel');
const auth = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

const app = express();
app.use(cors({ origin: [env.clientUrl, `http://localhost:${env.port}`] }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/authRoutes'));

// Everything below requires a valid token
for (const name of ['employee', 'department', 'shift', 'report']) {
  app.use(`/api/${name}s`, auth, require(`./routes/${name}Routes`));
}
app.use('/api/attendance', auth, require('./routes/attendanceRoutes'));
app.use('/api/leaves', auth, require('./routes/leaveRoutes'));
app.use('/api/settings', auth, require('./routes/settingsRoutes'));
app.use('/api/biometric', require('./routes/biometricRoutes'));

const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(errorHandler);

async function ensureSchema() {
  const { host, port, user, password, database } = env.db;
  const conn = await mysql.createConnection({ host, port, user, password, multipleStatements: true });
  try {
    const [dbs] = await conn.query('SHOW DATABASES LIKE ?', [database]);
    let hasUsers = false;
    if (dbs.length) {
      const [tables] = await conn.query(
        'SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = ? LIMIT 1',
        [database, 'users'],
      );
      hasUsers = tables.length > 0;
    }
    if (!hasUsers) {
      const sqlPath = path.join(__dirname, '..', 'database.sql');
      if (fs.existsSync(sqlPath)) {
        const sql = fs.readFileSync(sqlPath, 'utf8')
          .replace(/CREATE DATABASE IF NOT EXISTS attendify/g, `CREATE DATABASE IF NOT EXISTS \`${database}\``)
          .replace(/USE attendify;/g, `USE \`${database}\`;`);
        await conn.query(sql);
        console.log(`Database '${database}' initialized automatically.`);
      }
    }
  } finally {
    await conn.end();
  }
}

async function ensureAdmin() {
  if (await users.count()) return;
  const { name, email, password } = env.admin;
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env');
  await users.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  console.log(`Admin account created for ${email}`);
}

ensureSchema()
  .then(ensureAdmin)
  .then(() => app.listen(env.port, () => console.log(`Attendify API on http://localhost:${env.port}`)))
  .catch((error) => {
    console.error('Startup failed:', error.message || error.code);
    process.exit(1);
  });
