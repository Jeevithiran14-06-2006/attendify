const crypto = require('crypto');
const { attendancePercentage, minutesAfterStart } = require('./attendance');

/** Deterministic SHA-256 hash for ID proof / fingerprint template lookups. */
function hashCredential(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return crypto.createHash('sha256').update(raw.trim().toUpperCase()).digest('hex');
}

/** Cosine similarity (0..1 clamped for non-negative/normalized vectors). */
function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = Number(a[i]) || 0;
    const y = Number(b[i]) || 0;
    dot += x * y;
    magA += x * x;
    magB += y * y;
  }
  if (magA === 0 || magB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB))));
}

/** Match a live face descriptor against enrolled employee descriptors. */
function matchFaceDescriptor(probe, enrolledProfiles, threshold = 0.8) {
  let best = null;
  let bestScore = 0;
  for (const profile of enrolledProfiles) {
    if (!profile.face_descriptor) continue;
    let stored;
    try {
      stored = typeof profile.face_descriptor === 'string'
        ? JSON.parse(profile.face_descriptor)
        : profile.face_descriptor;
    } catch {
      continue;
    }
    const score = cosineSimilarity(probe, stored);
    if (score > bestScore) {
      bestScore = score;
      best = profile;
    }
  }
  const confidence = Math.round(bestScore * 1000) / 10;
  if (!best || bestScore < threshold) return { matched: null, confidence, score: bestScore };
  return { matched: best, confidence, score: bestScore };
}

/**
 * Evaluate anti-passback cooldown, rapid device switching, and off-shift scans.
 * Returns { duplicateBlocked, anomalyFlag, reason }.
 */
function detectPunchAnomaly({
  lastLog,
  currentDeviceId,
  punchTimestampMs,
  punchTime,
  shiftStart,
  cooldownSeconds = 120,
}) {
  if (lastLog && lastLog.scanned_at) {
    const lastMs = new Date(String(lastLog.scanned_at).replace(' ', 'T')).getTime();
    const elapsedSeconds = Number.isFinite(lastMs) ? (punchTimestampMs - lastMs) / 1000 : Infinity;

    if (elapsedSeconds >= 0 && elapsedSeconds < cooldownSeconds && lastLog.event_type !== 'rejected') {
      return {
        duplicateBlocked: true,
        anomalyFlag: true,
        reason: `Anti-passback cooldown active (${Math.ceil(cooldownSeconds - elapsedSeconds)}s remaining)`,
      };
    }

    if (
      lastLog.device_id
      && currentDeviceId
      && Number(lastLog.device_id) !== Number(currentDeviceId)
      && elapsedSeconds >= 0
      && elapsedSeconds < 600
    ) {
      return {
        duplicateBlocked: false,
        anomalyFlag: true,
        reason: `Rapid terminal switch within ${Math.max(1, Math.round(elapsedSeconds / 60))} min`,
      };
    }
  }

  if (shiftStart && punchTime) {
    const diff = minutesAfterStart(punchTime, shiftStart);
    if (diff < -180) {
      return {
        duplicateBlocked: false,
        anomalyFlag: true,
        reason: `Off-shift scan (${Math.abs(diff)} min before shift start)`,
      };
    }
  }

  return { duplicateBlocked: false, anomalyFlag: false, reason: null };
}

/**
 * Compute consecutive on-time streak, punctuality %, and weighted Reliability Score (0-100).
 * Expects attendance records sorted newest-first (attendance_date DESC).
 */
function computeReliabilityMetrics(records = []) {
  let present = 0;
  let absent = 0;
  let halfDay = 0;
  let onTime = 0;
  let markedWorkDays = 0;
  let streak = 0;
  let streakActive = true;

  for (const r of records) {
    if (r.status === 'leave') continue;
    if (r.status === 'present') {
      present += 1;
      markedWorkDays += 1;
      if (!r.is_late) onTime += 1;
    } else if (r.status === 'half_day') {
      halfDay += 1;
      markedWorkDays += 1;
      if (!r.is_late) onTime += 1;
    } else if (r.status === 'absent') {
      absent += 1;
    }

    if (streakActive) {
      if (r.status === 'present' && !r.is_late) streak += 1;
      else streakActive = false;
    }
  }

  const attendanceRate = attendancePercentage({ present, absent, half_day: halfDay });
  const punctualityRate = markedWorkDays ? Math.round((onTime / markedWorkDays) * 1000) / 10 : 0;
  const reliabilityScore = Math.round(attendanceRate * 0.65 + punctualityRate * 0.35);

  return {
    streak,
    attendance_rate: attendanceRate,
    punctuality_rate: punctualityRate,
    reliability_score: reliabilityScore,
  };
}

module.exports = {
  hashCredential,
  cosineSimilarity,
  matchFaceDescriptor,
  detectPunchAnomaly,
  computeReliabilityMetrics,
};
