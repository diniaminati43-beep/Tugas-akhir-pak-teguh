const fs = require('fs');
const { db, DB_PATH, logActivity } = require('../db/database');
const { authenticateRequest, hashPassword, sanitizeText } = require('../security/security');
const { sendJson, readJsonBody } = require('../utils/httpHelpers');

function toCsv(rows) {
  if (!rows || rows.length === 0) return '\uFEFFTidak ada data\n';
  const keys = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))];
  return '\uFEFF' + lines.join('\r\n');
}

async function handleAdminRoutes(req, res, urlPath, query) {
  // === LAPORAN & EXPORT CSV/EXCEL ===
  if (req.method === 'GET' && urlPath === '/api/reports') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'kasir']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    const type = query.get('type') || 'visits';
    const from = sanitizeText(query.get('from') || '2000-01-01', 20);
    const to = sanitizeText(query.get('to') || '2099-12-31', 20);
    const format = query.get('format') || 'json';

    let rows = [];
    if (type === 'patients') {
      rows = db.prepare('SELECT medical_record_no, nik, full_name, gender, birth_date, phone, address, blood_type, created_at FROM patients ORDER BY id DESC').all();
    } else if (type === 'inpatient') {
      rows = db.prepare(`
        SELECT p.medical_record_no, p.full_name AS patient_name, r.room_number, r.room_class, d.full_name AS doctor_name, a.admit_date, a.discharge_date, a.status
        FROM admissions a JOIN patients p ON p.id = a.patient_id JOIN rooms r ON r.id = a.room_id JOIN doctors d ON d.id = a.doctor_id
        WHERE a.admit_date BETWEEN ? AND ? ORDER BY a.id DESC
      `).all(from, to);
    } else if (type === 'revenue') {
      rows = db.prepare(`
        SELECT i.invoice_no, p.full_name AS patient_name, i.consultation_fee, i.action_fee, i.room_fee, i.medicine_fee, i.lab_fee, i.total_amount, i.status, i.created_at
        FROM invoices i JOIN patients p ON p.id = i.patient_id
        WHERE substr(i.created_at, 1, 10) BETWEEN ? AND ? ORDER BY i.id DESC
      `).all(from, to);
    } else if (type === 'medicine_usage') {
      rows = db.prepare(`
        SELECT m.medicine_code, m.name AS medicine_name, mt.tx_type, mt.quantity, mt.unit_price, mt.notes, mt.created_at
        FROM medicine_transactions mt JOIN medicines m ON m.id = mt.medicine_id
        WHERE substr(mt.created_at, 1, 10) BETWEEN ? AND ? ORDER BY mt.id DESC
      `).all(from, to);
    } else if (type === 'laboratory') {
      rows = db.prepare(`
        SELECT lr.request_no, p.full_name AS patient_name, lr.test_type, lr.request_date, lr.status, lr.lab_fee, res.result_summary
        FROM laboratory_requests lr JOIN patients p ON p.id = lr.patient_id LEFT JOIN laboratory_results res ON res.lab_request_id = lr.id
        WHERE lr.request_date BETWEEN ? AND ? ORDER BY lr.id DESC
      `).all(from, to);
    } else {
      rows = db.prepare(`
        SELECT r.registration_no, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name, sp.polyclinic_name, r.visit_date, r.service_type, r.status
        FROM registrations r JOIN patients p ON p.id = r.patient_id JOIN doctors d ON d.id = r.doctor_id JOIN specializations sp ON sp.id = r.specialization_id
        WHERE r.visit_date BETWEEN ? AND ? ORDER BY r.id DESC
      `).all(from, to);
    }

    if (format === 'csv') {
      const csv = toCsv(rows);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="laporan_${type}_bhumi_waras.csv"`
      });
      res.end(csv);
      return true;
    }

    sendJson(res, 200, { type, from, to, data: rows });
    return true;
  }

  // === PENGATURAN RUMAH SAKIT, USER & ROLES, AUDIT TRAIL, BACKUP ===
  if (req.method === 'GET' && urlPath === '/api/settings') {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const pairs = db.prepare('SELECT key, value FROM hospital_settings').all();
    const settings = Object.fromEntries(pairs.map((p) => [p.key, p.value]));
    sendJson(res, 200, { data: settings });
    return true;
  }

  if (req.method === 'PUT' && urlPath === '/api/settings') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const upd = db.prepare('INSERT OR REPLACE INTO hospital_settings (key, value) VALUES (?, ?)');
    for (const k of ['hospital_name', 'hospital_subtitle', 'tagline', 'address', 'phone', 'default_language']) {
      if (body[k] !== undefined) upd.run(k, sanitizeText(body[k], 250));
    }
    logActivity(auth.user, 'UPDATE_SETTINGS', 'settings', 'hospital_settings', 'Profil & pengaturan rumah sakit diperbarui');
    sendJson(res, 200, { message: 'Pengaturan rumah sakit berhasil disimpan.' });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/roles') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    sendJson(res, 200, { data: db.prepare('SELECT * FROM roles ORDER BY id ASC').all() });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/users') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const users = db.prepare(`
      SELECT u.id, u.username, u.email, u.full_name, u.phone, u.is_active, u.two_factor_enabled, u.created_at,
             r.id AS role_id, r.code AS role_code, r.name AS role_name
      FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.id ASC
    `).all();
    sendJson(res, 200, { data: users });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/users') {
    const auth = authenticateRequest(req, ['super_admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const username = sanitizeText(body.username, 60);
    const email = sanitizeText(body.email, 120);
    const fullName = sanitizeText(body.fullName, 120);
    const roleId = Number(body.roleId);
    const password = String(body.password || 'bhumiwaras123');
    if (!username || !email || !fullName || !roleId) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Username, email, nama lengkap, dan role wajib diisi.' });
      return true;
    }
    try {
      const info = db.prepare('INSERT INTO users (role_id, username, email, password_hash, full_name, phone, two_factor_enabled) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(roleId, username, email, hashPassword(password), fullName, sanitizeText(body.phone || '-', 30), body.twoFactorEnabled ? 1 : 0);
      logActivity(auth.user, 'CREATE_USER', 'settings', username, `Akun pengguna ${username} dibuat`);
      sendJson(res, 201, { id: info.lastInsertRowid, message: 'Pengguna baru berhasil ditambahkan.' });
    } catch (err) {
      sendJson(res, 409, { error: 'DUPLICATE_USER', message: err.message });
    }
    return true;
  }

  const userToggleMatch = urlPath.match(/^\/api\/users\/(\d+)\/security$/);
  if (req.method === 'PATCH' && userToggleMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const targetId = Number(userToggleMatch[1]);
    const body = await readJsonBody(req);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Pengguna tidak ditemukan.' }); return true; }

    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active;
    const twoFactor = body.twoFactorEnabled !== undefined ? (body.twoFactorEnabled ? 1 : 0) : existing.two_factor_enabled;
    db.prepare('UPDATE users SET is_active = ?, two_factor_enabled = ? WHERE id = ?').run(isActive, twoFactor, targetId);
    logActivity(auth.user, 'UPDATE_USER_SECURITY', 'settings', existing.username, `Status aktif=${isActive}, 2FA=${twoFactor}`);
    sendJson(res, 200, { message: 'Pengaturan keamanan akun diperbarui.' });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/activity-logs') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rows = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 100').all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/backup') {
    const auth = authenticateRequest(req, ['super_admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const buf = fs.readFileSync(DB_PATH);
    logActivity(auth.user, 'BACKUP_DATABASE', 'settings', 'hms_bhumi_waras.sqlite', `Backup database (${buf.length} bytes)`);
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="backup_hms_bhumi_waras_${new Date().toISOString().slice(0, 10)}.sqlite"`
    });
    res.end(buf);
    return true;
  }

  // === STANDAR INTERNASIONAL (HL7 FHIR R4 PREVIEW) ===
  if (req.method === 'GET' && urlPath === '/api/standards/fhir-preview') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const samplePatient = db.prepare('SELECT * FROM patients ORDER BY id ASC LIMIT 1').get();
    const fhirBundle = {
      resourceType: 'Bundle',
      type: 'collection',
      meta: {
        profile: ['https://fhir.kemkes.go.id/r4/StructureDefinition/Patient'],
        note: 'Format pertukaran HL7 FHIR R4 / kesiapan integrasi SATUSEHAT (simulasi internal, bukan klaim sertifikasi resmi).'
      },
      entry: samplePatient ? [{
        resource: {
          resourceType: 'Patient',
          id: samplePatient.medical_record_no,
          identifier: [
            { system: 'https://fhir.kemkes.go.id/id/nik', value: samplePatient.nik },
            { system: 'urn:bhumiwaras:rm', value: samplePatient.medical_record_no }
          ],
          name: [{ text: samplePatient.full_name }],
          gender: samplePatient.gender === 'L' ? 'male' : 'female',
          birthDate: samplePatient.birth_date
        }
      }] : []
    };
    sendJson(res, 200, { data: fhirBundle });
    return true;
  }

  return false;
}

module.exports = { handleAdminRoutes };
