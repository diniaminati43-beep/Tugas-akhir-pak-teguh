const { db, logActivity } = require('../db/database');
const { authenticateRequest, sanitizeText } = require('../security/security');
const { sendJson, readJsonBody, upsertOpenInvoiceForPatient } = require('../utils/httpHelpers');

async function handleClinicalRoutes(req, res, urlPath, query) {
  // === DASHBOARD ===
  if (req.method === 'GET' && urlPath === '/api/dashboard') {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    const today = new Date().toISOString().slice(0, 10);
    const totalPatients = db.prepare('SELECT COUNT(*) AS cnt FROM patients').get().cnt;
    const totalDoctors = db.prepare("SELECT COUNT(*) AS cnt FROM doctors WHERE status = 'aktif'").get().cnt;
    const todayPatients = db.prepare('SELECT COUNT(*) AS cnt FROM registrations WHERE visit_date = ?').get(today).cnt;
    const inpatientCount = db.prepare("SELECT COUNT(*) AS cnt FROM admissions WHERE status = 'dirawat'").get().cnt;
    const availableRooms = db.prepare("SELECT COUNT(*) AS cnt FROM rooms WHERE status = 'tersedia'").get().cnt;
    const totalRevenue = db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM payments").get().total;

    const doctorSchedules = db.prepare(`
      SELECT d.id, d.full_name, d.status, sp.name AS specialization, sp.polyclinic_name,
             s.day_of_week, s.start_time, s.end_time, s.quota
      FROM doctors d
      JOIN specializations sp ON sp.id = d.specialization_id
      LEFT JOIN schedules s ON s.doctor_id = d.id
      WHERE d.status = 'aktif'
      ORDER BY d.id ASC
    `).all();

    let queues;
    if (auth.user.role === 'pasien' && auth.user.linkedPatientId) {
      queues = db.prepare(`
        SELECT q.*, p.full_name AS patient_name, p.medical_record_no, d.full_name AS doctor_name
        FROM queues q
        JOIN registrations r ON r.id = q.registration_id
        JOIN patients p ON p.id = r.patient_id
        JOIN doctors d ON d.id = r.doctor_id
        WHERE r.patient_id = ?
        ORDER BY q.id DESC LIMIT 10
      `).all(auth.user.linkedPatientId);
    } else {
      queues = db.prepare(`
        SELECT q.*, p.full_name AS patient_name, p.medical_record_no, d.full_name AS doctor_name
        FROM queues q
        JOIN registrations r ON r.id = q.registration_id
        JOIN patients p ON p.id = r.patient_id
        JOIN doctors d ON d.id = r.doctor_id
        ORDER BY q.id DESC LIMIT 8
      `).all();
    }

    const notifications = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 6').all();
    const lowStockCount = db.prepare('SELECT COUNT(*) AS cnt FROM medicines WHERE stock <= min_stock').get().cnt;

    // 7-day chart trend (combining real today count with historical demo trend)
    const visitSeries = [
      { label: 'H-6', visits: 18 },
      { label: 'H-5', visits: 24 },
      { label: 'H-4', visits: 21 },
      { label: 'H-3', visits: 29 },
      { label: 'H-2', visits: 26 },
      { label: 'H-1', visits: 31 },
      { label: 'Hari Ini', visits: todayPatients }
    ];
    const revenueSeries = [
      { label: 'H-6', amount: 4200000 },
      { label: 'H-5', amount: 5650000 },
      { label: 'H-4', amount: 4900000 },
      { label: 'H-3', amount: 6800000 },
      { label: 'H-2', amount: 6150000 },
      { label: 'H-1', amount: 7400000 },
      { label: 'Hari Ini', amount: totalRevenue }
    ];

    sendJson(res, 200, {
      kpis: { totalPatients, totalDoctors, todayPatients, inpatientCount, availableRooms, totalRevenue, lowStockCount },
      visitSeries,
      revenueSeries,
      doctorSchedules,
      queues,
      notifications
    });
    return true;
  }

  // === PATIENTS ===
  if (req.method === 'GET' && urlPath === '/api/patients') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat', 'resepsionis', 'apoteker', 'petugas_lab', 'kasir']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    const search = sanitizeText(query.get('q') || '', 100);
    const like = `%${search}%`;
    const rows = db.prepare(`
      SELECT * FROM patients
      WHERE medical_record_no LIKE ? OR full_name LIKE ? OR nik LIKE ? OR phone LIKE ?
      ORDER BY id DESC
    `).all(like, like, like, like);
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/patients') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'resepsionis', 'perawat']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    const body = await readJsonBody(req);
    const nik = sanitizeText(body.nik, 32);
    const fullName = sanitizeText(body.fullName || body.full_name, 120);
    const gender = body.gender === 'L' || body.gender === 'P' ? body.gender : null;
    const birthDate = sanitizeText(body.birthDate || body.birth_date, 20);
    const phone = sanitizeText(body.phone, 30);
    const address = sanitizeText(body.address, 250);
    const bloodType = sanitizeText(body.bloodType || body.blood_type || '-', 5);
    const allergyNotes = sanitizeText(body.allergyNotes || body.allergy_notes || 'Tidak ada alergi tercatat', 250);

    if (!nik || !fullName || !gender || !birthDate || !phone || !address) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Seluruh identitas wajib pasien (NIK, Nama, Gender, Tgl Lahir, Telepon, Alamat) harus diisi.' });
      return true;
    }

    const dup = db.prepare('SELECT id, medical_record_no FROM patients WHERE nik = ?').get(nik);
    if (dup) {
      sendJson(res, 409, { error: 'DUPLICATE_PATIENT', message: `NIK sudah terdaftar pada nomor rekam medis ${dup.medical_record_no}.` });
      return true;
    }

    const nextSeq = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM patients').get().nextId;
    const rmNo = `RM-BW-${String(nextSeq).padStart(4, '0')}`;
    const info = db.prepare(
      'INSERT INTO patients (medical_record_no, nik, full_name, gender, birth_date, phone, address, blood_type, allergy_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(rmNo, nik, fullName, gender, birthDate, phone, address, bloodType, allergyNotes);

    const created = db.prepare('SELECT * FROM patients WHERE id = ?').get(info.lastInsertRowid);
    logActivity(auth.user, 'CREATE_PATIENT', 'patients', rmNo, `Pasien baru ${fullName} (${rmNo}) didaftarkan`);
    sendJson(res, 201, { data: created });
    return true;
  }

  const patMatch = urlPath.match(/^\/api\/patients\/(\d+)$/);
  if (req.method === 'PUT' && patMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'resepsionis', 'perawat']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(patMatch[1]);
    const existing = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Pasien tidak ditemukan.' }); return true; }

    const body = await readJsonBody(req);
    const fullName = sanitizeText(body.fullName || body.full_name || existing.full_name, 120);
    const phone = sanitizeText(body.phone || existing.phone, 30);
    const address = sanitizeText(body.address || existing.address, 250);
    const gender = body.gender === 'L' || body.gender === 'P' ? body.gender : existing.gender;
    const birthDate = sanitizeText(body.birthDate || body.birth_date || existing.birth_date, 20);
    const bloodType = sanitizeText(body.bloodType || body.blood_type || existing.blood_type, 5);
    const allergyNotes = sanitizeText(body.allergyNotes || body.allergy_notes || existing.allergy_notes, 250);

    db.prepare(
      'UPDATE patients SET full_name = ?, gender = ?, birth_date = ?, phone = ?, address = ?, blood_type = ?, allergy_notes = ? WHERE id = ?'
    ).run(fullName, gender, birthDate, phone, address, bloodType, allergyNotes, id);

    const updated = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
    logActivity(auth.user, 'UPDATE_PATIENT', 'patients', updated.medical_record_no, `Data pasien ${updated.full_name} diperbarui`);
    sendJson(res, 200, { data: updated });
    return true;
  }

  if (req.method === 'DELETE' && patMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(patMatch[1]);
    const existing = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Pasien tidak ditemukan.' }); return true; }

    try {
      db.prepare('DELETE FROM patients WHERE id = ?').run(id);
      logActivity(auth.user, 'DELETE_PATIENT', 'patients', existing.medical_record_no, `Data pasien ${existing.full_name} dihapus`);
      sendJson(res, 200, { message: `Data pasien ${existing.full_name} berhasil dihapus.` });
    } catch (_err) {
      sendJson(res, 409, { error: 'HAS_RELATIONS', message: 'Pasien memiliki transaksi tagihan/rawat inap aktif dan tidak dapat dihapus permanen.' });
    }
    return true;
  }

  const patHistMatch = urlPath.match(/^\/api\/patients\/(\d+)\/history$/);
  if (req.method === 'GET' && patHistMatch) {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(patHistMatch[1]);
    if (auth.user.role === 'pasien' && auth.user.linkedPatientId !== id) {
      sendJson(res, 403, { error: 'FORBIDDEN', message: 'Pasien hanya dapat melihat riwayat kunjungan pribadi.' });
      return true;
    }
    const registrations = db.prepare(`
      SELECT r.*, d.full_name AS doctor_name, sp.polyclinic_name
      FROM registrations r
      JOIN doctors d ON d.id = r.doctor_id
      JOIN specializations sp ON sp.id = r.specialization_id
      WHERE r.patient_id = ?
      ORDER BY r.id DESC
    `).all(id);
    sendJson(res, 200, { data: registrations });
    return true;
  }

  // === DOCTORS & SPECIALIZATIONS ===
  if (req.method === 'GET' && urlPath === '/api/specializations') {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    sendJson(res, 200, { data: db.prepare('SELECT * FROM specializations ORDER BY id ASC').all() });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/doctors') {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rows = db.prepare(`
      SELECT d.*, sp.name AS specialization_name, sp.polyclinic_name,
             s.day_of_week, s.start_time, s.end_time, s.quota
      FROM doctors d
      JOIN specializations sp ON sp.id = d.specialization_id
      LEFT JOIN schedules s ON s.doctor_id = d.id
      ORDER BY d.id ASC
    `).all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/doctors') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const fullName = sanitizeText(body.fullName || body.full_name, 120);
    const specializationId = Number(body.specializationId || body.specialization_id);
    const strNumber = sanitizeText(body.strNumber || body.str_number, 60);
    const sipNumber = sanitizeText(body.sipNumber || body.sip_number, 60);
    const phone = sanitizeText(body.phone || '-', 30);
    const consultationFee = Number(body.consultationFee || 150000);
    const status = body.status === 'tidak_aktif' ? 'tidak_aktif' : 'aktif';

    if (!fullName || !specializationId || !strNumber || !sipNumber) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Nama dokter, spesialisasi, STR, dan SIP wajib diisi.' });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const info = db.prepare(
        'INSERT INTO doctors (specialization_id, full_name, str_number, sip_number, phone, consultation_fee, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(specializationId, fullName, strNumber, sipNumber, phone, consultationFee, status);
      db.prepare(
        'INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, quota) VALUES (?, ?, ?, ?, ?)'
      ).run(
        info.lastInsertRowid,
        sanitizeText(body.dayOfWeek || 'Senin - Jumat', 60),
        sanitizeText(body.startTime || '08:00', 10),
        sanitizeText(body.endTime || '14:00', 10),
        Number(body.quota || 25)
      );
      db.exec('COMMIT');
      logActivity(auth.user, 'CREATE_DOCTOR', 'doctors', info.lastInsertRowid, `Dokter ${fullName} ditambahkan`);
      sendJson(res, 201, { id: info.lastInsertRowid, message: 'Dokter berhasil ditambahkan.' });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 409, { error: 'CONFLICT', message: err.message });
    }
    return true;
  }

  const docMatch = urlPath.match(/^\/api\/doctors\/(\d+)$/);
  if (req.method === 'PUT' && docMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(docMatch[1]);
    const existing = db.prepare('SELECT * FROM doctors WHERE id = ?').get(id);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Dokter tidak ditemukan.' }); return true; }
    const body = await readJsonBody(req);
    db.prepare(
      'UPDATE doctors SET full_name = ?, specialization_id = ?, phone = ?, consultation_fee = ?, status = ? WHERE id = ?'
    ).run(
      sanitizeText(body.fullName || existing.full_name, 120),
      Number(body.specializationId || existing.specialization_id),
      sanitizeText(body.phone || existing.phone, 30),
      Number(body.consultationFee ?? existing.consultation_fee),
      body.status === 'tidak_aktif' ? 'tidak_aktif' : 'aktif',
      id
    );
    if (body.dayOfWeek || body.startTime || body.endTime) {
      db.prepare('UPDATE schedules SET day_of_week = COALESCE(?, day_of_week), start_time = COALESCE(?, start_time), end_time = COALESCE(?, end_time) WHERE doctor_id = ?')
        .run(body.dayOfWeek || null, body.startTime || null, body.endTime || null, id);
    }
    logActivity(auth.user, 'UPDATE_DOCTOR', 'doctors', id, `Data dokter ID ${id} diperbarui`);
    sendJson(res, 200, { message: 'Data dokter berhasil diperbarui.' });
    return true;
  }

  // === REGISTRATIONS ===
  if (req.method === 'GET' && urlPath === '/api/registrations') {
    const auth = authenticateRequest(req);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    let rows;
    if (auth.user.role === 'pasien' && auth.user.linkedPatientId) {
      rows = db.prepare(`
        SELECT r.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               sp.polyclinic_name, q.queue_number, q.status AS queue_status
        FROM registrations r
        JOIN patients p ON p.id = r.patient_id
        JOIN doctors d ON d.id = r.doctor_id
        JOIN specializations sp ON sp.id = r.specialization_id
        LEFT JOIN queues q ON q.registration_id = r.id
        WHERE r.patient_id = ?
        ORDER BY r.id DESC
      `).all(auth.user.linkedPatientId);
    } else {
      rows = db.prepare(`
        SELECT r.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               sp.polyclinic_name, q.queue_number, q.status AS queue_status
        FROM registrations r
        JOIN patients p ON p.id = r.patient_id
        JOIN doctors d ON d.id = r.doctor_id
        JOIN specializations sp ON sp.id = r.specialization_id
        LEFT JOIN queues q ON q.registration_id = r.id
        ORDER BY r.id DESC
      `).all();
    }
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/registrations') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'resepsionis']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const patientId = Number(body.patientId);
    const doctorId = Number(body.doctorId);
    const visitDate = sanitizeText(body.visitDate || new Date().toISOString().slice(0, 10), 20);
    const serviceType = body.serviceType === 'rawat_inap' ? 'rawat_inap' : 'rawat_jalan';
    const complaint = sanitizeText(body.complaint || 'Konsultasi medis', 250);

    const doc = db.prepare('SELECT d.*, sp.id AS spec_id, sp.code AS spec_code, sp.polyclinic_name FROM doctors d JOIN specializations sp ON sp.id = d.specialization_id WHERE d.id = ?').get(doctorId);
    const pat = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
    if (!doc || !pat) {
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Pasien atau dokter tidak ditemukan.' });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const nextReg = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM registrations').get().nextId;
      const regNo = `REG-${visitDate.replace(/-/g, '')}-${String(nextReg).padStart(3, '0')}`;
      const regInfo = db.prepare(
        'INSERT INTO registrations (registration_no, patient_id, doctor_id, specialization_id, visit_date, service_type, complaint, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(regNo, patientId, doctorId, doc.spec_id, visitDate, serviceType, complaint, 'terdaftar', auth.user.id);

      const qCount = db.prepare('SELECT COUNT(*) + 1 AS seq FROM queues WHERE polyclinic_name = ? AND queue_date = ?').get(doc.polyclinic_name, visitDate).seq;
      const queueNo = `${doc.spec_code[0]}-${String(qCount).padStart(3, '0')}`;
      db.prepare('INSERT INTO queues (registration_id, polyclinic_name, queue_number, queue_date, status) VALUES (?, ?, ?, ?, ?)')
        .run(regInfo.lastInsertRowid, doc.polyclinic_name, queueNo, visitDate, 'menunggu');

      upsertOpenInvoiceForPatient(db, patientId, regInfo.lastInsertRowid, { consultationFee: doc.consultation_fee });
      db.exec('COMMIT');

      logActivity(auth.user, 'CREATE_REGISTRATION', 'registrations', regNo, `Pendaftaran ${pat.full_name} ke ${doc.polyclinic_name} (Antrean ${queueNo})`);
      sendJson(res, 201, {
        data: {
          id: regInfo.lastInsertRowid,
          registrationNo: regNo,
          queueNumber: queueNo,
          polyclinicName: doc.polyclinic_name,
          patientName: pat.full_name,
          medicalRecordNo: pat.medical_record_no,
          doctorName: doc.full_name,
          visitDate,
          serviceType
        }
      });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  // === QUEUES ===
  if (req.method === 'GET' && urlPath === '/api/queues') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat', 'resepsionis']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const poly = sanitizeText(query.get('poly') || '', 60);
    const sql = poly
      ? `SELECT q.*, r.registration_no, r.service_type, p.full_name AS patient_name, p.medical_record_no, d.full_name AS doctor_name
         FROM queues q JOIN registrations r ON r.id = q.registration_id JOIN patients p ON p.id = r.patient_id JOIN doctors d ON d.id = r.doctor_id
         WHERE q.polyclinic_name = ? ORDER BY q.id DESC`
      : `SELECT q.*, r.registration_no, r.service_type, p.full_name AS patient_name, p.medical_record_no, d.full_name AS doctor_name
         FROM queues q JOIN registrations r ON r.id = q.registration_id JOIN patients p ON p.id = r.patient_id JOIN doctors d ON d.id = r.doctor_id
         ORDER BY q.id DESC`;
    const rows = poly ? db.prepare(sql).all(poly) : db.prepare(sql).all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  const queueMatch = urlPath.match(/^\/api\/queues\/(\d+)\/status$/);
  if (req.method === 'PATCH' && queueMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'resepsionis', 'perawat', 'dokter']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(queueMatch[1]);
    const body = await readJsonBody(req);
    const allowed = ['menunggu', 'dipanggil', 'diperiksa', 'selesai'];
    if (!allowed.includes(body.status)) {
      sendJson(res, 400, { error: 'INVALID_STATUS', message: 'Status antrean tidak valid.' });
      return true;
    }
    const existing = db.prepare('SELECT * FROM queues WHERE id = ?').get(id);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Antrean tidak ditemukan.' }); return true; }

    const calledAt = body.status === 'dipanggil' ? new Date().toISOString() : existing.called_at;
    db.prepare('UPDATE queues SET status = ?, called_at = ? WHERE id = ?').run(body.status, calledAt, id);
    const regStatus = body.status === 'selesai' ? 'selesai' : (body.status === 'menunggu' ? 'terdaftar' : 'berlangsung');
    db.prepare('UPDATE registrations SET status = ? WHERE id = ?').run(regStatus, existing.registration_id);

    logActivity(auth.user, 'QUEUE_STATUS', 'queues', existing.queue_number, `Antrean ${existing.queue_number} -> ${body.status}`);
    sendJson(res, 200, { message: `Status antrean ${existing.queue_number} diperbarui menjadi ${body.status}.` });
    return true;
  }

  // === MEDICAL RECORDS (CLINICAL ROLES + PATIENT READ-ONLY OWN) ===
  if (req.method === 'GET' && urlPath === '/api/medical-records') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat', 'pasien']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    let rows;
    if (auth.user.role === 'pasien') {
      if (!auth.user.linkedPatientId) { sendJson(res, 200, { data: [] }); return true; }
      rows = db.prepare(`
        SELECT mr.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               dg.icd10_code, dg.diagnosis_name, dg.severity, rx.prescription_no, rx.status AS rx_status
        FROM medical_records mr
        JOIN patients p ON p.id = mr.patient_id
        JOIN doctors d ON d.id = mr.doctor_id
        LEFT JOIN diagnoses dg ON dg.medical_record_id = mr.id
        LEFT JOIN prescriptions rx ON rx.medical_record_id = mr.id
        WHERE mr.patient_id = ?
        ORDER BY mr.id DESC
      `).all(auth.user.linkedPatientId);
    } else {
      rows = db.prepare(`
        SELECT mr.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               dg.icd10_code, dg.diagnosis_name, dg.severity, rx.prescription_no, rx.status AS rx_status
        FROM medical_records mr
        JOIN patients p ON p.id = mr.patient_id
        JOIN doctors d ON d.id = mr.doctor_id
        LEFT JOIN diagnoses dg ON dg.medical_record_id = mr.id
        LEFT JOIN prescriptions rx ON rx.medical_record_id = mr.id
        ORDER BY mr.id DESC
      `).all();
    }
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/medical-records') {
    const auth = authenticateRequest(req, ['super_admin', 'dokter', 'perawat']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }

    const body = await readJsonBody(req);
    const patientId = Number(body.patientId);
    const doctorId = Number(body.doctorId || auth.user.linkedDoctorId || 1);
    const registrationId = body.registrationId ? Number(body.registrationId) : null;
    const chiefComplaint = sanitizeText(body.chiefComplaint, 300);
    const allergyHistory = sanitizeText(body.allergyHistory || 'Tidak ada alergi tercatat', 250);
    const clinicalNotes = sanitizeText(body.clinicalNotes || '', 600);
    const medicalAction = sanitizeText(body.medicalAction || 'Konsultasi & Pemeriksaan', 250);
    const actionFee = Number(body.actionFee || 0);
    const vitalSigns = sanitizeText(body.vitalSigns || 'TD 120/80, N 80, S 36.6C', 150);
    const icd10Code = sanitizeText(body.icd10Code || 'Z00.0', 20);
    const diagnosisName = sanitizeText(body.diagnosisName || '', 200);
    const rxItems = Array.isArray(body.prescriptionItems) ? body.prescriptionItems : [];

    if (!patientId || !chiefComplaint || !diagnosisName) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Pasien, keluhan utama, dan diagnosis wajib diisi.' });
      return true;
    }

    if (rxItems.length > 0 && !['super_admin', 'dokter'].includes(auth.user.role)) {
      sendJson(res, 403, { error: 'FORBIDDEN', message: 'Hanya Dokter yang berwenang menerbitkan resep obat elektronik.' });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const mrInfo = db.prepare(
        'INSERT INTO medical_records (patient_id, doctor_id, registration_id, visit_date, chief_complaint, allergy_history, clinical_notes, medical_action, action_fee, vital_signs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(patientId, doctorId, registrationId, today, chiefComplaint, allergyHistory, clinicalNotes, medicalAction, actionFee, vitalSigns);

      db.prepare('INSERT INTO diagnoses (medical_record_id, icd10_code, diagnosis_name, severity) VALUES (?, ?, ?, ?)')
        .run(mrInfo.lastInsertRowid, icd10Code, diagnosisName, sanitizeText(body.severity || 'sedang', 20));

      let createdRxNo = null;
      if (rxItems.length > 0) {
        const nextRx = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM prescriptions').get().nextId;
        createdRxNo = `RX-BW-${String(nextRx).padStart(4, '0')}`;
        const rxInfo = db.prepare(
          'INSERT INTO prescriptions (prescription_no, medical_record_id, patient_id, doctor_id, status, notes) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(createdRxNo, mrInfo.lastInsertRowid, patientId, doctorId, 'PENDING', sanitizeText(body.rxNotes || '', 250));

        const insItem = db.prepare('INSERT INTO prescription_items (prescription_id, medicine_id, quantity, dosage) VALUES (?, ?, ?, ?)');
        for (const item of rxItems) {
          insItem.run(rxInfo.lastInsertRowid, Number(item.medicineId), Number(item.quantity || 1), sanitizeText(item.dosage || '3x1', 100));
        }
      }

      if (actionFee > 0) {
        upsertOpenInvoiceForPatient(db, patientId, registrationId, { actionFee });
      }
      db.exec('COMMIT');

      logActivity(auth.user, 'CREATE_MEDICAL_RECORD', 'medical_records', mrInfo.lastInsertRowid, `Rekam medis pasien ID ${patientId} disimpan` + (createdRxNo ? ` + Resep ${createdRxNo}` : ''));
      sendJson(res, 201, { id: mrInfo.lastInsertRowid, prescriptionNo: createdRxNo, message: 'Rekam medis berhasil disimpan.' });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  return false;
}

module.exports = { handleClinicalRoutes };
