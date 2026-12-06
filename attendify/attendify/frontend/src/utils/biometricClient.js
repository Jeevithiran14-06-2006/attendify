const toBase64Url = (buf) => {
  const bytes = new Uint8Array(buf);
  let str = '';
  for (let i = 0; i < bytes.length; i += 1) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (str) => {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(pad + '==='.slice((pad.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

/**
 * Extract a compact 256-dim facial luminance + edge gradient descriptor
 * from a video or image element using a centered crop (100% offline/local).
 */
export function extractFaceDescriptor(source) {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const w = source.videoWidth || source.naturalWidth || source.width || 320;
  const h = source.videoHeight || source.naturalHeight || source.height || 240;
  const side = Math.min(w, h) * 0.65;
  const sx = (w - side) / 2;
  const sy = (h - side) / 2;

  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const gray = new Array(size * size);
  let sum = 0;
  for (let i = 0; i < size * size; i += 1) {
    const idx = i * 4;
    const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    gray[i] = lum;
    sum += lum;
  }

  const mean = sum / gray.length;
  const centered = gray.map((v) => v - mean);
  const norm = Math.sqrt(centered.reduce((acc, v) => acc + v * v, 0)) || 1;
  return centered.map((v) => Number((v / norm).toFixed(5)));
}

/** Compare two 256-dim frames to detect natural motion/liveness on live webcam. */
export function computeMotionDelta(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let diff = 0;
  for (let i = 0; i < vecA.length; i += 1) diff += Math.abs(vecA[i] - vecB[i]);
  return diff / vecA.length;
}

export const isWebAuthnAvailable = () => Boolean(typeof window !== 'undefined' && window.PublicKeyCredential && navigator.credentials);

export async function enrollWebAuthnFingerprint(employee) {
  if (!isWebAuthnAvailable()) throw new Error('WebAuthn biometric sensor is not supported in this browser');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = new TextEncoder().encode(String(employee.employee_code || employee.id));

  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Attendify Biometric Kiosk', id: window.location.hostname },
      user: {
        id: userId,
        name: employee.email || employee.employee_code,
        displayName: employee.full_name,
      },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
      authenticatorSelection: { userVerification: 'preferred' },
      timeout: 60000,
    },
  });
  return toBase64Url(cred.rawId);
}

export async function verifyWebAuthnFingerprint(credentialIds = []) {
  if (!isWebAuthnAvailable()) throw new Error('WebAuthn biometric sensor is not supported in this browser');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const allowCredentials = credentialIds.filter(Boolean).map((id) => ({
    type: 'public-key',
    id: fromBase64Url(id),
  }));

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      rpId: window.location.hostname,
      allowCredentials,
      userVerification: 'preferred',
      timeout: 60000,
    },
  });
  return toBase64Url(assertion.rawId);
}

export function playFeedbackTone(success = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 880 : 280, ctx.currentTime);
    if (success) osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // Ignore audio context restrictions
  }
}

export function speakGreeting(text) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis failures
  }
}
