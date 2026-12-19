const crypto = require('crypto');

const JWT_SECRET = process.env.HMS_JWT_SECRET || 'bhumi-waras-international-hms-2026-secret';
const revokedTokenIds = new Set();
const twoFactorChallenges = new Map();

function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(plainPassword, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  const derived = crypto.scryptSync(String(plainPassword), salt, 64);
  const storedBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function b64uEncode(str) {
  return Buffer.from(str, 'utf8').toString('base64url');
}

function b64uDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

function signSessionToken(userPayload, expiresInSec = 28800) {
  const header = b64uEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const payload = b64uEncode(JSON.stringify({
    ...userPayload,
    jti,
    iat: now,
    exp: now + expiresInSec
  }));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function verifySessionToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const claims = JSON.parse(b64uDecode(payload));
  if (claims.exp && claims.exp < Math.floor(Date.now() / 1000)) return null;
  if (claims.jti && revokedTokenIds.has(claims.jti)) return null;
  return claims;
}

function revokeToken(jti) {
  if (jti) revokedTokenIds.add(jti);
}

function createTwoFactorChallenge(user) {
  const challengeId = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 999999));
  twoFactorChallenges.set(challengeId, {
    userId: user.id,
    code,
    expiresAt: Date.now() + 5 * 60 * 1000
  });
  return { challengeId, code };
}

function verifyTwoFactorChallenge(challengeId, code) {
  const entry = twoFactorChallenges.get(challengeId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    twoFactorChallenges.delete(challengeId);
    return null;
  }
  if (String(code).trim() !== entry.code) return null;
  twoFactorChallenges.delete(challengeId);
  return entry.userId;
}

function sanitizeText(input, maxLen = 500) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .trim()
    .slice(0, maxLen);
}

// Matriks Hak Akses 9 Role (RBAC)
const ROLE_MODULES = {
  super_admin: ['dashboard', 'patients', 'doctors', 'registrations', 'queues', 'medical_records', 'inpatient', 'pharmacy', 'laboratory', 'billing', 'reports', 'settings'],
  admin: ['dashboard', 'patients', 'doctors', 'registrations', 'queues', 'inpatient', 'pharmacy', 'laboratory', 'billing', 'reports', 'settings'],
  dokter: ['dashboard', 'patients', 'doctors', 'queues', 'medical_records', 'inpatient', 'pharmacy', 'laboratory'],
  perawat: ['dashboard', 'patients', 'queues', 'medical_records', 'inpatient', 'laboratory'],
  resepsionis: ['dashboard', 'patients', 'doctors', 'registrations', 'queues'],
  apoteker: ['dashboard', 'pharmacy', 'patients'],
  petugas_lab: ['dashboard', 'laboratory', 'patients'],
  kasir: ['dashboard', 'billing', 'patients', 'reports'],
  pasien: ['dashboard', 'medical_records', 'laboratory', 'billing', 'registrations']
};

function getAllowedModules(roleCode) {
  return ROLE_MODULES[roleCode] || ['dashboard'];
}

function authenticateRequest(req, allowedRoles = []) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED', message: 'Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.' };
  }
  const claims = verifySessionToken(authHeader.slice(7).trim());
  if (!claims) {
    return { ok: false, status: 401, error: 'INVALID_SESSION', message: 'Sesi telah kedaluwarsa atau telah keluar.' };
  }
  if (allowedRoles.length > 0 && !allowedRoles.includes(claims.role)) {
    return { ok: false, status: 403, error: 'FORBIDDEN', message: `Peran ${claims.role} tidak memiliki hak akses untuk fitur ini.` };
  }
  return { ok: true, user: claims };
}

module.exports = {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  revokeToken,
  createTwoFactorChallenge,
  verifyTwoFactorChallenge,
  sanitizeText,
  getAllowedModules,
  authenticateRequest,
  ROLE_MODULES
};
