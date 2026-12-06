const { transaction } = require('../config/db');
const biometric = require('../models/biometricModel');
const attendance = require('../models/attendanceModel');
const employees = require('../models/employeeModel');
const settings = require('../models/settingsModel');
const { ApiError, asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');
const { evaluateAttendance } = require('../utils/attendance');
const { today } = require('../utils/dates');
const { hashCredential, matchFaceDescriptor } = require('../utils/biometric');
const { detectPunchAnomaly } = require('../utils/biometric');

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const safeRaw = (value) => (value ? String(value).slice(0, 120) : null);

async function resolveEmployee({
  method,
  identifier,
  face_descriptor,
  fingerprint_template,
  webauthn_credential_id,
  secondary_identifier,
  liveness_passed,
  reported_confidence,
}) {
  if (method === 'face' || method === 'multi_factor') {
    if (liveness_passed === false) {
      return { errorStatus: 403, errorMessage: 'Liveness check failed (possible spoof attempt)', confidence: 0, anomalyReason: 'Liveness check failed' };
    }
    if (!Array.isArray(face_descriptor) || face_descriptor.length < 16) {
      throw new ApiError(400, 'Face scan data is required for face verification');
    }
    const faces = await biometric.findEnrolledFaces();
    const match = matchFaceDescriptor(face_descriptor, faces, 0.78);
    if (!match.matched) {
      return {
        errorStatus: 404,
        errorMessage: `Face not recognized (best similarity ${match.confidence}%)`,
        confidence: match.confidence,
        anomalyReason: 'Unrecognized face scan',
      };
    }

    if (method === 'multi_factor') {
      const sec = String(secondary_identifier || '').trim();
      if (!sec) throw new ApiError(400, 'Secondary ID proof / badge is required for multi-factor mode');
      const secEmp = await biometric.findEmployeeByIdCredential({ raw: sec, hash: hashCredential(sec) });
      if (!secEmp || secEmp.id !== match.matched.id) {
        return {
          employee: match.matched,
          errorStatus: 403,
          errorMessage: 'Multi-factor verification failed: face and ID proof belong to different employees',
          confidence: match.confidence,
          anomalyReason: 'Multi-factor identity mismatch',
        };
      }
    }
    return { employee: match.matched, confidence: match.confidence };
  }

  if (method === 'fingerprint') {
    const raw = String(identifier || '').trim();
    const fpTemplate = String(fingerprint_template || '').trim();
    const webauthnId = String(webauthn_credential_id || '').trim();
    if (!raw && !fpTemplate && !webauthnId) {
      throw new ApiError(400, 'Fingerprint template or WebAuthn credential is required');
    }
    const emp = await biometric.findEmployeeByFingerprint({
      template: fpTemplate,
      rawHash: raw ? hashCredential(`FP-TEMPLATE-${raw}`) : '',
      webauthnId,
    });
    if (!emp && raw) {
      // Also check raw template hash directly if a hardware terminal sends its raw template token
      const direct = await biometric.findEmployeeByFingerprint({
        template: hashCredential(raw),
        rawHash: raw,
        webauthnId,
      });
      if (direct) return { employee: direct, confidence: Number(reported_confidence) || 98.5 };
    }
    if (!emp) {
      return {
        errorStatus: 404,
        errorMessage: 'Fingerprint template not recognized',
        confidence: 0,
        anomalyReason: 'Unmatched fingerprint scan',
      };
    }
    return { employee: emp, confidence: Number(reported_confidence) || 98.8 };
  }

  if (method === 'id_proof') {
    const raw = String(identifier || '').trim();
    if (!raw) throw new ApiError(400, 'ID proof number, badge UID, or employee code is required');
    const emp = await biometric.findEmployeeByIdCredential({ raw, hash: hashCredential(raw) });
    if (!emp) {
      return {
        errorStatus: 404,
        errorMessage: 'No employee matched that ID proof or badge',
        confidence: 0,
        anomalyReason: 'Unrecognized ID proof / badge',
      };
    }
    return { employee: emp, confidence: 100 };
  }

  throw new ApiError(400, 'Unsupported verification method');
}

async function processBiometricScan(device, payload) {
  if (device.status !== 'online') {
    throw new ApiError(403, `Device ${device.device_code} is currently ${device.status}`);
  }
  await biometric.touchHeartbeat(device.id, 'online');

  const method = payload.method;
  const rawId = safeRaw(payload.identifier || payload.secondary_identifier || payload.webauthn_credential_id || method);
  const resolved = await resolveEmployee(payload);

  if (resolved.errorStatus) {
    await biometric.insertLog({
      device_id: device.id,
      employee_id: resolved.employee?.id || null,
      verification_method: method,
      event_type: 'rejected',
      confidence_score: resolved.confidence || 0,
      liveness_passed: payload.liveness_passed !== false,
      anomaly_flag: true,
      anomaly_reason: resolved.anomalyReason,
      raw_identifier: rawId,
    });
    throw new ApiError(resolved.errorStatus, resolved.errorMessage);
  }

  const employee = resolved.employee;
  if (employee.status !== 'active') {
    await biometric.insertLog({
      device_id: device.id,
      employee_id: employee.id,
      verification_method: method,
      event_type: 'rejected',
      confidence_score: resolved.confidence,
      liveness_passed: payload.liveness_passed !== false,
      anomaly_flag: true,
      anomaly_reason: 'Inactive employee attempted biometric scan',
      raw_identifier: rawId,
    });
    throw new ApiError(403, `${employee.full_name} is inactive`);
  }

  const scanDate = today();
  const scanTime = payload.punch_time || nowHHMM();
  const lastLog = await biometric.lastLogForEmployeeToday(employee.id, scanDate);
  const anomaly = detectPunchAnomaly({
    lastLog,
    currentDeviceId: device.id,
    punchTimestampMs: Date.now(),
    punchTime: scanTime,
    shiftStart: employee.start_time,
    cooldownSeconds: payload.bypass_cooldown ? 0 : 120,
  });

  if (anomaly.duplicateBlocked) {
    await biometric.insertLog({
      device_id: device.id,
      employee_id: employee.id,
      verification_method: method,
      event_type: 'duplicate_blocked',
      confidence_score: resolved.confidence,
      liveness_passed: true,
      anomaly_flag: true,
      anomaly_reason: anomaly.reason,
      raw_identifier: rawId,
    });
    throw new ApiError(409, `${employee.full_name} already scanned moments ago. ${anomaly.reason}`);
  }

  const config = await settings.get();
  const tag = `[${device.device_code}:${method}]`;

  const { eventType, attendanceRecord } = await transaction(async (connection) => {
    const existing = await attendance.find(employee.id, scanDate, connection);
    const isCheckOut = existing && existing.check_in && !['absent', 'leave'].includes(existing.status);
    const type = isCheckOut ? 'check_out' : 'check_in';
    const checkIn = isCheckOut ? existing.check_in.slice(0, 5) : scanTime;
    const checkOut = isCheckOut ? scanTime : null;

    const evaluated = evaluateAttendance(
      { status: 'present', checkIn, checkOut },
      employee.start_time,
      config,
    );
    const notes = existing?.notes
      ? (existing.notes.includes(tag) ? existing.notes : `${existing.notes} ${tag}`.slice(0, 255))
      : `Biometric ${type.replace('_', '-')} ${tag}`;

    const record = {
      ...evaluated,
      employee_id: employee.id,
      attendance_date: scanDate,
      shift_id: existing?.shift_id || employee.shift_id,
      notes,
    };
    await attendance.upsert(record, connection);
    return { eventType: type, attendanceRecord: record };
  });

  await biometric.insertLog({
    device_id: device.id,
    employee_id: employee.id,
    verification_method: method,
    event_type: eventType,
    confidence_score: resolved.confidence,
    liveness_passed: payload.liveness_passed !== false,
    anomaly_flag: anomaly.anomalyFlag,
    anomaly_reason: anomaly.reason,
    raw_identifier: rawId,
  });

  const reliability = await biometric.employeeReliability(employee.id);
  return {
    message: `${employee.full_name} ${eventType === 'check_in' ? 'checked in' : 'checked out'} via ${method.replace('_', ' ')}`,
    event_type: eventType,
    employee: {
      id: employee.id,
      employee_code: employee.employee_code,
      full_name: employee.full_name,
      department_name: employee.department_name,
      shift_name: employee.shift_name,
      start_time: employee.start_time,
      end_time: employee.end_time,
    },
    attendance: attendanceRecord,
    verification: {
      method,
      confidence_score: resolved.confidence,
      liveness_passed: payload.liveness_passed !== false,
      anomaly_flag: anomaly.anomalyFlag,
      anomaly_reason: anomaly.reason,
      device_code: device.device_code,
      device_name: device.name,
      device_location: device.location,
    },
    reliability,
  };
}

exports.overview = asyncHandler(async (req, res) => {
  const [devices, enrollments, logs, leaderboard] = await Promise.all([
    biometric.listDevices(),
    biometric.listEnrollments(),
    biometric.recentLogs(40),
    biometric.leaderboard(),
  ]);
  const enrolledFace = enrollments.filter((e) => e.has_face).length;
  const enrolledFp = enrollments.filter((e) => e.has_fingerprint).length;
  const enrolledId = enrollments.filter((e) => e.has_id_proof).length;
  const anomalies = logs.filter((l) => Boolean(l.anomaly_flag));

  res.json({
    stats: {
      total_devices: devices.length,
      online_devices: devices.filter((d) => d.status === 'online').length,
      total_employees: enrollments.length,
      enrolled_face: enrolledFace,
      enrolled_fingerprint: enrolledFp,
      enrolled_id_proof: enrolledId,
      anomalies_count: anomalies.length,
    },
    devices,
    enrollments,
    logs,
    anomalies,
    leaderboard,
  });
});

exports.listDevices = asyncHandler(async (req, res) => res.json({ data: await biometric.listDevices() }));

exports.createDevice = asyncHandler(async (req, res) => {
  const data = validate(req.body, {
    device_code: { type: 'string', required: true, max: 40 },
    name: { type: 'string', required: true, max: 100 },
    location: { type: 'string', required: true, max: 120 },
    device_type: { required: true, oneOf: ['zkteco_push', 'hikvision_isapi', 'webauthn_kiosk', 'rest_webhook'] },
    capabilities: { type: 'string', max: 80 },
  });
  data.device_code = data.device_code.toUpperCase().replace(/\s+/g, '-');
  data.capabilities = data.capabilities || 'face,fingerprint,id_proof';
  const id = await biometric.createDevice(data);
  res.status(201).json({ message: 'Biometric terminal registered', data: await biometric.findDeviceById(id) });
});

exports.updateDevice = asyncHandler(async (req, res) => {
  const device = await biometric.findDeviceById(req.params.id);
  if (!device) throw new ApiError(404, 'Biometric device not found');
  const data = validate(req.body, {
    status: { required: true, oneOf: ['online', 'offline', 'maintenance'] },
  });
  await biometric.updateDevice(device.id, data);
  res.json({ message: `Device marked ${data.status}`, data: await biometric.findDeviceById(device.id) });
});

exports.removeDevice = asyncHandler(async (req, res) => {
  const device = await biometric.findDeviceById(req.params.id);
  if (!device) throw new ApiError(404, 'Biometric device not found');
  await biometric.removeDevice(device.id);
  res.json({ message: 'Biometric terminal deleted' });
});

exports.enrollEmployee = asyncHandler(async (req, res) => {
  const employee = await employees.findById(req.params.employeeId);
  if (!employee) throw new ApiError(404, 'Employee not found');

  const {
    id_proof_type,
    id_proof_number,
    badge_uid,
    fingerprint_token,
    webauthn_credential_id,
    face_descriptor,
  } = req.body || {};

  const payload = {};
  if (id_proof_type) payload.id_proof_type = String(id_proof_type).trim().slice(0, 40);
  if (id_proof_number) {
    const cleanNum = String(id_proof_number).trim().slice(0, 64);
    payload.id_proof_number = cleanNum;
    payload.id_proof_hash = hashCredential(cleanNum);
  }
  if (badge_uid) payload.badge_uid = String(badge_uid).trim().toUpperCase().slice(0, 64);
  if (fingerprint_token) {
    payload.fingerprint_template = hashCredential(String(fingerprint_token));
    payload.fingerprint_enrolled_at = new Date();
  }
  if (webauthn_credential_id) {
    payload.webauthn_credential_id = String(webauthn_credential_id).trim().slice(0, 255);
    payload.fingerprint_enrolled_at = new Date();
  }
  if (Array.isArray(face_descriptor) && face_descriptor.length >= 16) {
    payload.face_descriptor = JSON.stringify(face_descriptor.map((n) => Number(n) || 0));
    payload.face_enrolled_at = new Date();
  }

  if (!Object.keys(payload).length) throw new ApiError(400, 'Provide at least one biometric or ID credential to enroll');
  await biometric.upsertEnrollment(employee.id, payload);
  res.json({
    message: `Biometric profile updated for ${employee.full_name}`,
    data: await biometric.findEnrollmentByEmployeeId(employee.id),
  });
});

exports.employeeProfile = asyncHandler(async (req, res) => {
  const employee = await employees.findById(req.params.employeeId);
  if (!employee) throw new ApiError(404, 'Employee not found');
  const [enrollment, logs, reliability] = await Promise.all([
    biometric.findEnrollmentByEmployeeId(employee.id),
    biometric.logsByEmployee(employee.id, 15),
    biometric.employeeReliability(employee.id),
  ]);
  res.json({ data: { enrollment, logs, reliability } });
});

exports.kioskVerify = asyncHandler(async (req, res) => {
  const { device_code, method } = validate(req.body, {
    device_code: { type: 'string', required: true, max: 40 },
    method: { required: true, oneOf: ['face', 'fingerprint', 'id_proof', 'multi_factor'] },
  });
  const device = await biometric.findDeviceByCode(device_code);
  if (!device) throw new ApiError(404, 'Biometric device not found');
  const result = await processBiometricScan(device, { ...req.body, method });
  res.json(result);
});

/** Hardware terminal heartbeat (authenticated via x-device-key). */
exports.hardwareHeartbeat = asyncHandler(async (req, res) => {
  const deviceCode = req.body?.device_code || req.headers['x-device-code'];
  const deviceKey = req.headers['x-device-key'] || req.body?.device_key;
  if (!deviceCode || !deviceKey) throw new ApiError(401, 'Missing device_code or x-device-key');
  const device = await biometric.findDeviceByCode(deviceCode);
  if (!device || device.api_key !== deviceKey) throw new ApiError(401, 'Invalid hardware terminal credentials');
  await biometric.touchHeartbeat(device.id, 'online');
  res.json({ status: 'ok', device_code: device.device_code, server_time: new Date().toISOString() });
});

/** Hardware terminal punch webhook (ZKTeco/Hikvision/REST bridge, authenticated via x-device-key). */
exports.hardwarePunch = asyncHandler(async (req, res) => {
  const deviceCode = req.body?.device_code || req.headers['x-device-code'];
  const deviceKey = req.headers['x-device-key'] || req.body?.device_key;
  if (!deviceCode || !deviceKey) throw new ApiError(401, 'Missing device_code or x-device-key');
  const device = await biometric.findDeviceByCode(deviceCode);
  if (!device || device.api_key !== deviceKey) throw new ApiError(401, 'Invalid hardware terminal credentials');

  const { method } = validate(req.body, {
    method: { required: true, oneOf: ['face', 'fingerprint', 'id_proof', 'multi_factor'] },
  });
  const result = await processBiometricScan(device, { ...req.body, method });
  res.json(result);
});
