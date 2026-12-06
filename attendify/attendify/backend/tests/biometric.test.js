const test = require('node:test');
const assert = require('node:assert');
const {
  hashCredential,
  cosineSimilarity,
  matchFaceDescriptor,
  detectPunchAnomaly,
  computeReliabilityMetrics,
} = require('../utils/biometric');

test('hashCredential normalizes case and whitespace deterministically', () => {
  assert.equal(hashCredential('  emp0001 '), hashCredential('EMP0001'));
  assert.equal(hashCredential('EMP0001').length, 64);
});

test('matchFaceDescriptor matches the closest enrolled profile above threshold', () => {
  const enrolled = [
    { id: 1, full_name: 'Aarav', face_descriptor: JSON.stringify([1, 0, 0, 0]) },
    { id: 2, full_name: 'Priya', face_descriptor: JSON.stringify([0, 1, 0, 0]) },
  ];
  const hit = matchFaceDescriptor([0.96, 0.28, 0, 0], enrolled, 0.8);
  assert.equal(hit.matched.id, 1);
  assert.ok(hit.confidence >= 95);

  const miss = matchFaceDescriptor([0, 0, 1, 0], enrolled, 0.8);
  assert.equal(miss.matched, null);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test('detectPunchAnomaly enforces anti-passback cooldown and rapid terminal switch', () => {
  const now = new Date('2026-12-05T09:05:00').getTime();
  const duplicate = detectPunchAnomaly({
    lastLog: { device_id: 1, event_type: 'check_in', scanned_at: '2026-12-05 09:04:10' },
    currentDeviceId: 1,
    punchTimestampMs: now,
    punchTime: '09:05',
    shiftStart: '09:00:00',
  });
  assert.equal(duplicate.duplicateBlocked, true);
  assert.equal(duplicate.anomalyFlag, true);

  const swapped = detectPunchAnomaly({
    lastLog: { device_id: 1, event_type: 'check_in', scanned_at: '2026-12-05 09:00:00' },
    currentDeviceId: 2,
    punchTimestampMs: now,
    punchTime: '09:05',
    shiftStart: '09:00:00',
  });
  assert.equal(swapped.duplicateBlocked, false);
  assert.equal(swapped.anomalyFlag, true);
  assert.match(swapped.reason, /Rapid terminal switch/);
});

test('computeReliabilityMetrics calculates streak, punctuality, and reliability score', () => {
  const records = [
    { attendance_date: '2026-12-05', status: 'present', is_late: 0 },
    { attendance_date: '2026-12-04', status: 'present', is_late: 0 },
    { attendance_date: '2026-12-03', status: 'leave', is_late: 0 },
    { attendance_date: '2026-12-02', status: 'present', is_late: 1 },
    { attendance_date: '2026-12-01', status: 'present', is_late: 0 },
  ];
  const r = computeReliabilityMetrics(records);
  assert.equal(r.streak, 2);
  assert.equal(r.attendance_rate, 100);
  assert.equal(r.punctuality_rate, 75);
  assert.equal(r.reliability_score, 91);
});

const { verifyFirebaseIdToken } = require('../utils/firebaseVerify');

test('verifyFirebaseIdToken rejects when projectId is missing or token is malformed', async () => {
  await assert.rejects(() => verifyFirebaseIdToken('fake.token.here', ''), /FIREBASE_PROJECT_ID/);
  await assert.rejects(() => verifyFirebaseIdToken('not-a-jwt', 'demo-project'), /Invalid Firebase token header/);
});
