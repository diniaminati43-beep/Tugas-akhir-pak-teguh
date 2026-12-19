const { db, logActivity } = require('../db/database');
const {
  verifyPassword,
  hashPassword,
  signSessionToken,
  revokeToken,
  createTwoFactorChallenge,
  verifyTwoFactorChallenge,
  getAllowedModules,
  authenticateRequest,
  sanitizeText
} = require('../security/security');
const { sendJson, readJsonBody } = require('../utils/httpHelpers');

function buildUserResponse(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    role: row.role_code,
    roleName: row.role_name,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    linkedPatientId: row.linked_patient_id,
    linkedDoctorId: row.linked_doctor_id,
    allowedModules: getAllowedModules(row.role_code)
  };
}

function getUserByIdentifier(identifier) {
  return db.prepare(`
    SELECT u.*, r.code AS role_code, r.name AS role_name
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.username = ? OR u.email = ?
  `).get(identifier, identifier);
}

function getUserById(id) {
  return db.prepare(`
    SELECT u.*, r.code AS role_code, r.name AS role_name
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(id);
}

async function handleAuthRoutes(req, res, urlPath) {
  if (req.method === 'POST' && urlPath === '/api/auth/login') {
    const body = await readJsonBody(req);
    const identifier = sanitizeText(body.identifier || body.username || body.email, 120);
    const password = String(body.password || '');

    if (!identifier || !password) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Username/email dan password wajib diisi.' });
      return true;
    }

    const user = getUserByIdentifier(identifier);
    if (!user || !verifyPassword(password, user.password_hash)) {
      logActivity(null, 'LOGIN_FAILED', 'auth', identifier, 'Kredensial tidak valid');
      sendJson(res, 401, { error: 'INVALID_CREDENTIALS', message: 'Username/email atau password salah.' });
      return true;
    }

    if (!user.is_active) {
      sendJson(res, 403, { error: 'ACCOUNT_DISABLED', message: 'Akun dinonaktifkan oleh administrator.' });
      return true;
    }

    if (user.two_factor_enabled) {
      const challenge = createTwoFactorChallenge(user);
      logActivity({ id: user.id, username: user.username, role: user.role_code }, 'LOGIN_2FA_CHALLENGE', 'auth', user.id, 'Kode 2FA dikirim');
      sendJson(res, 200, {
        requires2FA: true,
        challengeId: challenge.challengeId,
        devOtpPreview: challenge.code,
        message: 'Masukkan kode verifikasi 2FA 6 digit.'
      });
      return true;
    }

    const profile = buildUserResponse(user);
    const token = signSessionToken({
      id: profile.id,
      username: profile.username,
      fullName: profile.fullName,
      role: profile.role,
      linkedPatientId: profile.linkedPatientId,
      linkedDoctorId: profile.linkedDoctorId
    });
    logActivity(profile, 'LOGIN_SUCCESS', 'auth', profile.id, `Login berhasil sebagai ${profile.roleName}`);
    sendJson(res, 200, { token, user: profile });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/verify-2fa') {
    const body = await readJsonBody(req);
    const userId = verifyTwoFactorChallenge(body.challengeId, body.code);
    if (!userId) {
      sendJson(res, 401, { error: 'INVALID_2FA', message: 'Kode 2FA salah atau kedaluwarsa.' });
      return true;
    }
    const user = getUserById(userId);
    const profile = buildUserResponse(user);
    const token = signSessionToken({
      id: profile.id,
      username: profile.username,
      fullName: profile.fullName,
      role: profile.role,
      linkedPatientId: profile.linkedPatientId,
      linkedDoctorId: profile.linkedDoctorId
    });
    logActivity(profile, 'LOGIN_2FA_SUCCESS', 'auth', profile.id, 'Verifikasi 2FA berhasil');
    sendJson(res, 200, { token, user: profile });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/forgot-password') {
    const body = await readJsonBody(req);
    const identifier = sanitizeText(body.identifier, 120);
    const user = getUserByIdentifier(identifier);
    if (!user) {
      sendJson(res, 404, { error: 'USER_NOT_FOUND', message: 'Akun dengan username/email tersebut tidak ditemukan.' });
      return true;
    }
    if (body.newPassword && String(body.newPassword).length >= 6) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(body.newPassword), user.id);
      logActivity({ id: user.id, username: user.username, role: user.role_code }, 'PASSWORD_RESET', 'auth', user.id, 'Password diperbarui via Lupa Password');
      sendJson(res, 200, { message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.' });
      return true;
    }
    logActivity({ id: user.id, username: user.username, role: user.role_code }, 'PASSWORD_RESET_REQUEST', 'auth', user.id, 'Permintaan reset password dicatat');
    sendJson(res, 200, { message: `Instruksi reset password telah dicatat untuk ${user.email}. Anda dapat langsung mengatur kata sandi baru.` });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/logout') {
    const auth = authenticateRequest(req);
    if (!auth.ok) {
      sendJson(res, auth.status, auth);
      return true;
    }
    revokeToken(auth.user.jti);
    logActivity(auth.user, 'LOGOUT', 'auth', auth.user.id, 'Pengguna keluar dari sesi');
    sendJson(res, 200, { message: 'Logout berhasil.' });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/auth/me') {
    const auth = authenticateRequest(req);
    if (!auth.ok) {
      sendJson(res, auth.status, auth);
      return true;
    }
    const user = getUserById(auth.user.id);
    if (!user) {
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Pengguna tidak ditemukan.' });
      return true;
    }
    sendJson(res, 200, { user: buildUserResponse(user) });
    return true;
  }

  return false;
}

module.exports = { handleAuthRoutes };
