const https = require('https');
const jwt = require('jsonwebtoken');

let cachedCerts = null;
let cachedAt = 0;
let cacheTtlMs = 3600 * 1000;

function fetchGoogleCerts() {
  if (cachedCerts && Date.now() - cachedAt < cacheTtlMs) return Promise.resolve(cachedCerts);

  return new Promise((resolve, reject) => {
    const url = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Failed to fetch Firebase public keys (HTTP ${res.statusCode})`));
      }
      const cc = res.headers['cache-control'] || '';
      const match = cc.match(/max-age=(\d+)/);
      if (match) cacheTtlMs = Number(match[1]) * 1000;

      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          cachedCerts = JSON.parse(raw);
          cachedAt = Date.now();
          resolve(cachedCerts);
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

/**
 * Cryptographically verify a Firebase ID token against Google's public x509 keys.
 * Returns the decoded claims ({ uid, email, name, email_verified, ... }).
 */
async function verifyFirebaseIdToken(idToken, projectId) {
  if (!projectId) throw new Error('FIREBASE_PROJECT_ID is not configured on the backend');
  const decodedHeader = jwt.decode(idToken, { complete: true });
  const kid = decodedHeader?.header?.kid;
  if (!kid) throw new Error('Invalid Firebase token header');

  const certs = await fetchGoogleCerts();
  const cert = certs[kid];
  if (!cert) throw new Error('Unknown Firebase signing key');

  const payload = jwt.verify(idToken, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  });

  if (!payload.sub || !payload.email) throw new Error('Firebase token is missing user email or subject');
  return {
    uid: payload.sub,
    email: payload.email,
    name: payload.name || payload.email.split('@')[0],
    email_verified: Boolean(payload.email_verified),
  };
}

module.exports = { verifyFirebaseIdToken };
