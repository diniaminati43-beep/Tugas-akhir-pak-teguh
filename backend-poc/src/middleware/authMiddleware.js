const crypto = require('crypto');

const SECRET = process.env.JWT_SECRET || 'rs-bhumi-waras-simrs-secret-2026';

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

/**
 * Membuat stateless JWT (HS256) untuk simulasi OAuth2 / JWT (NFR-03).
 */
function signJwt({ sub, role, expiresInSec = 3600 }) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(JSON.stringify({ sub, role, iat: now, exp: now + expiresInSec }));
  const signature = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function verifyJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }

  const decoded = JSON.parse(base64UrlDecode(payload));
  if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return decoded;
}

/**
 * Middleware autentikasi & RBAC tanpa state server (stateless).
 */
function authorize(req, allowedRoles = []) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'UNAUTHORIZED', message: 'Token Bearer JWT wajib disertakan.' };
  }

  const token = authHeader.slice(7).trim();
  const claims = verifyJwt(token);
  if (!claims) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'Token JWT tidak valid atau kedaluwarsa.' };
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(claims.role)) {
    return { ok: false, status: 403, error: 'FORBIDDEN', message: `Peran ${claims.role} tidak memiliki izin akses.` };
  }

  return { ok: true, user: claims };
}

module.exports = { signJwt, verifyJwt, authorize };
