const crypto = require('crypto');
const { query } = require('../config/db');
const { computeReliabilityMetrics } = require('../utils/biometric');
const { today, addDays } = require('../utils/dates');

const DEVICE_SELECT = `
  SELECT d.*,
    (SELECT COUNT(*) FROM biometric_logs l WHERE l.device_id = d.id AND l.scanned_at >= ?) AS punches_today,
    (SELECT COUNT(*) FROM biometric_logs l WHERE l.device_id = d.id) AS total_punches
  FROM biometric_devices d`;

module.exports = {
  listDevices: () => query(`${DEVICE_SELECT} ORDER BY d.id`, [`${today()} 00:00:00`]),
  findDeviceById: async (id) => (await query(`${DEVICE_SELECT} WHERE d.id = ?`, [`${today()} 00:00:00`, id]))[0],
  findDeviceByCode: async (code) => (await query('SELECT * FROM biometric_devices WHERE device_code = ?', [code]))[0],
  createDevice: async ({ device_code, name, location, device_type, capabilities, status }) => {
    const apiKey = `dev_${crypto.randomBytes(18).toString('hex')}`;
    const result = await query(
      `INSERT INTO biometric_devices (device_code, name, location, device_type, capabilities, api_key, status, last_heartbeat)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [device_code, name, location, device_type, capabilities, apiKey, status || 'online'],
    );
    return result.insertId;
  },
  updateDevice: (id, data) => {
    const fields = Object.keys(data);
    return query(
      `UPDATE biometric_devices SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
      [...fields.map((f) => data[f]), id],
    );
  },
  removeDevice: (id) => query('DELETE FROM biometric_devices WHERE id = ?', [id]),
  touchHeartbeat: (id, status = 'online') =>
    query('UPDATE biometric_devices SET last_heartbeat = NOW(), status = ? WHERE id = ?', [status, id]),

  listEnrollments: () =>
    query(`
      SELECT e.id AS employee_id, e.employee_code, e.full_name, e.email, e.status,
             d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time,
             b.id_proof_type, b.id_proof_number, b.badge_uid, b.webauthn_credential_id,
             (b.face_descriptor IS NOT NULL AND b.face_descriptor <> '') AS has_face,
             (b.fingerprint_template IS NOT NULL OR b.webauthn_credential_id IS NOT NULL) AS has_fingerprint,
             (b.id_proof_hash IS NOT NULL OR b.badge_uid IS NOT NULL) AS has_id_proof,
             b.face_enrolled_at, b.fingerprint_enrolled_at, b.updated_at AS biometric_updated_at
      FROM employees e
      JOIN departments d ON d.id = e.department_id
      JOIN shifts s ON s.id = e.shift_id
      LEFT JOIN employee_biometrics b ON b.employee_id = e.id
      ORDER BY e.full_name
    `),

  findEnrollmentByEmployeeId: async (employeeId) =>
    (await query(
      `SELECT e.id AS employee_id, e.employee_code, e.full_name, e.status,
              b.id_proof_type, b.id_proof_number, b.badge_uid, b.fingerprint_template,
              b.webauthn_credential_id,
              (b.face_descriptor IS NOT NULL AND b.face_descriptor <> '') AS has_face,
              (b.fingerprint_template IS NOT NULL OR b.webauthn_credential_id IS NOT NULL) AS has_fingerprint,
              (b.id_proof_hash IS NOT NULL OR b.badge_uid IS NOT NULL) AS has_id_proof,
              b.face_enrolled_at, b.fingerprint_enrolled_at
       FROM employees e
       LEFT JOIN employee_biometrics b ON b.employee_id = e.id
       WHERE e.id = ?`,
      [employeeId],
    ))[0],

  upsertEnrollment: (employeeId, payload) =>
    query(
      `INSERT INTO employee_biometrics
        (employee_id, id_proof_type, id_proof_number, id_proof_hash, badge_uid,
         fingerprint_template, webauthn_credential_id, face_descriptor, face_enrolled_at, fingerprint_enrolled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         id_proof_type = COALESCE(VALUES(id_proof_type), id_proof_type),
         id_proof_number = COALESCE(VALUES(id_proof_number), id_proof_number),
         id_proof_hash = COALESCE(VALUES(id_proof_hash), id_proof_hash),
         badge_uid = COALESCE(VALUES(badge_uid), badge_uid),
         fingerprint_template = COALESCE(VALUES(fingerprint_template), fingerprint_template),
         webauthn_credential_id = COALESCE(VALUES(webauthn_credential_id), webauthn_credential_id),
         face_descriptor = COALESCE(VALUES(face_descriptor), face_descriptor),
         face_enrolled_at = COALESCE(VALUES(face_enrolled_at), face_enrolled_at),
         fingerprint_enrolled_at = COALESCE(VALUES(fingerprint_enrolled_at), fingerprint_enrolled_at)`,
      [
        employeeId,
        payload.id_proof_type ?? null,
        payload.id_proof_number ?? null,
        payload.id_proof_hash ?? null,
        payload.badge_uid ?? null,
        payload.fingerprint_template ?? null,
        payload.webauthn_credential_id ?? null,
        payload.face_descriptor ?? null,
        payload.face_enrolled_at ?? null,
        payload.fingerprint_enrolled_at ?? null,
      ],
    ),

  findEnrolledFaces: () =>
    query(`
      SELECT e.*, d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time,
             b.face_descriptor
      FROM employee_biometrics b
      JOIN employees e ON e.id = b.employee_id
      JOIN departments d ON d.id = e.department_id
      JOIN shifts s ON s.id = e.shift_id
      WHERE b.face_descriptor IS NOT NULL AND b.face_descriptor <> ''
    `),

  findEmployeeByIdCredential: async ({ raw, hash }) =>
    (await query(
      `SELECT e.*, d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time,
              b.id_proof_type, b.id_proof_number, b.badge_uid
       FROM employees e
       JOIN departments d ON d.id = e.department_id
       JOIN shifts s ON s.id = e.shift_id
       LEFT JOIN employee_biometrics b ON b.employee_id = e.id
       WHERE UPPER(e.employee_code) = UPPER(?)
          OR UPPER(b.badge_uid) = UPPER(?)
          OR b.id_proof_hash = ?
       LIMIT 1`,
      [raw, raw, hash],
    ))[0],

  findEmployeeByFingerprint: async ({ template, rawHash, webauthnId }) =>
    (await query(
      `SELECT e.*, d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time
       FROM employee_biometrics b
       JOIN employees e ON e.id = b.employee_id
       JOIN departments d ON d.id = e.department_id
       JOIN shifts s ON s.id = e.shift_id
       WHERE b.fingerprint_template = ?
          OR b.fingerprint_template = ?
          OR b.webauthn_credential_id = ?
       LIMIT 1`,
      [template || null, rawHash || null, webauthnId || null],
    ))[0],

  insertLog: (entry) =>
    query(
      `INSERT INTO biometric_logs
        (device_id, employee_id, verification_method, event_type, confidence_score,
         liveness_passed, anomaly_flag, anomaly_reason, raw_identifier)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.device_id ?? null,
        entry.employee_id ?? null,
        entry.verification_method,
        entry.event_type,
        entry.confidence_score ?? 0,
        entry.liveness_passed !== false,
        Boolean(entry.anomaly_flag),
        entry.anomaly_reason ?? null,
        entry.raw_identifier ?? null,
      ],
    ),

  lastLogForEmployeeToday: async (employeeId, date) =>
    (await query(
      `SELECT * FROM biometric_logs
       WHERE employee_id = ? AND scanned_at >= ?
       ORDER BY scanned_at DESC, id DESC LIMIT 1`,
      [employeeId, `${date} 00:00:00`],
    ))[0],

  recentLogs: (limit = 40) =>
    query(
      `SELECT l.*, d.device_code, d.name AS device_name, d.location AS device_location,
              e.employee_code, e.full_name, dep.name AS department_name
       FROM biometric_logs l
       LEFT JOIN biometric_devices d ON d.id = l.device_id
       LEFT JOIN employees e ON e.id = l.employee_id
       LEFT JOIN departments dep ON dep.id = e.department_id
       ORDER BY l.scanned_at DESC, l.id DESC
       LIMIT ?`,
      [limit],
    ),

  logsByEmployee: (employeeId, limit = 15) =>
    query(
      `SELECT l.*, d.device_code, d.name AS device_name, d.location AS device_location
       FROM biometric_logs l
       LEFT JOIN biometric_devices d ON d.id = l.device_id
       WHERE l.employee_id = ?
       ORDER BY l.scanned_at DESC, l.id DESC
       LIMIT ?`,
      [employeeId, limit],
    ),

  async employeeReliability(employeeId) {
    const rows = await query(
      `SELECT attendance_date, status, is_late
       FROM attendance
       WHERE employee_id = ?
       ORDER BY attendance_date DESC
       LIMIT 90`,
      [employeeId],
    );
    return computeReliabilityMetrics(rows);
  },

  async leaderboard() {
    const cutoff = addDays(today(), -60);
    const active = await query(`
      SELECT e.id, e.employee_code, e.full_name, d.name AS department_name, s.name AS shift_name
      FROM employees e
      JOIN departments d ON d.id = e.department_id
      JOIN shifts s ON s.id = e.shift_id
      WHERE e.status = 'active'
      ORDER BY e.full_name
    `);
    const rows = await query(
      `SELECT employee_id, attendance_date, status, is_late
       FROM attendance
       WHERE attendance_date >= ?
       ORDER BY employee_id, attendance_date DESC`,
      [cutoff],
    );
    const byEmp = new Map();
    for (const r of rows) {
      if (!byEmp.has(r.employee_id)) byEmp.set(r.employee_id, []);
      byEmp.get(r.employee_id).push(r);
    }
    return active
      .map((emp) => ({
        ...emp,
        ...computeReliabilityMetrics(byEmp.get(emp.id) || []),
      }))
      .sort((a, b) => b.reliability_score - a.reliability_score || b.streak - a.streak);
  },
};
