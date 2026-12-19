const { db, logActivity } = require('../db/database');
const { authenticateRequest, sanitizeText } = require('../security/security');
const { sendJson, readJsonBody, upsertOpenInvoiceForPatient } = require('../utils/httpHelpers');

async function handleOperationsRoutes(req, res, urlPath) {
  // === RAWAT INAP (ROOMS & ADMISSIONS) ===
  if (req.method === 'GET' && urlPath === '/api/rooms') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat', 'resepsionis']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rooms = db.prepare('SELECT * FROM rooms ORDER BY room_number ASC').all();
    sendJson(res, 200, { data: rooms });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/rooms') {
    const auth = authenticateRequest(req, ['super_admin', 'admin']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const roomNo = sanitizeText(body.roomNumber, 20);
    const roomClass = ['VIP', 'Kelas 1', 'Kelas 2', 'Kelas 3'].includes(body.roomClass) ? body.roomClass : 'Kelas 3';
    const dailyRate = Number(body.dailyRate || 250000);
    const capacity = Number(body.capacity || 1);
    if (!roomNo) { sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Nomor kamar wajib diisi.' }); return true; }

    try {
      const info = db.prepare('INSERT INTO rooms (room_number, room_class, daily_rate, capacity, status) VALUES (?, ?, ?, ?, ?)')
        .run(roomNo, roomClass, dailyRate, capacity, 'tersedia');
      logActivity(auth.user, 'CREATE_ROOM', 'inpatient', roomNo, `Kamar ${roomNo} (${roomClass}) ditambahkan`);
      sendJson(res, 201, { id: info.lastInsertRowid, message: 'Kamar berhasil ditambahkan.' });
    } catch (err) {
      sendJson(res, 409, { error: 'DUPLICATE_ROOM', message: err.message });
    }
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/admissions') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rows = db.prepare(`
      SELECT a.*, p.medical_record_no, p.full_name AS patient_name,
             r.room_number, r.room_class, r.daily_rate, d.full_name AS doctor_name
      FROM admissions a
      JOIN patients p ON p.id = a.patient_id
      JOIN rooms r ON r.id = a.room_id
      JOIN doctors d ON d.id = a.doctor_id
      ORDER BY a.id DESC
    `).all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/admissions') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'perawat', 'dokter']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const patientId = Number(body.patientId);
    const roomId = Number(body.roomId);
    const doctorId = Number(body.doctorId || 1);
    const admitDate = sanitizeText(body.admitDate || new Date().toISOString().slice(0, 10), 20);
    const notes = sanitizeText(body.notes || 'Observasi rawat inap', 250);

    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room || room.status !== 'tersedia') {
      sendJson(res, 409, { error: 'ROOM_UNAVAILABLE', message: 'Kamar tidak tersedia atau sedang terisi.' });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const info = db.prepare('INSERT INTO admissions (patient_id, room_id, doctor_id, admit_date, status, notes) VALUES (?, ?, ?, ?, ?, ?)')
        .run(patientId, roomId, doctorId, admitDate, 'dirawat', notes);
      db.prepare("UPDATE rooms SET status = 'terisi' WHERE id = ?").run(roomId);
      db.exec('COMMIT');
      logActivity(auth.user, 'ADMIT_PATIENT', 'inpatient', info.lastInsertRowid, `Pasien ID ${patientId} masuk kamar ${room.room_number}`);
      sendJson(res, 201, { id: info.lastInsertRowid, message: `Pasien berhasil ditempatkan di kamar ${room.room_number}.` });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  const dischargeMatch = urlPath.match(/^\/api\/admissions\/(\d+)\/discharge$/);
  if (req.method === 'PATCH' && dischargeMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'perawat', 'dokter']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(dischargeMatch[1]);
    const adm = db.prepare('SELECT a.*, r.daily_rate, r.room_number FROM admissions a JOIN rooms r ON r.id = a.room_id WHERE a.id = ?').get(id);
    if (!adm || adm.status === 'pulang') {
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Data rawat inap aktif tidak ditemukan.' });
      return true;
    }
    const dischargeDate = new Date().toISOString().slice(0, 10);
    const msDiff = Math.max(1, Math.ceil((new Date(dischargeDate) - new Date(adm.admit_date)) / 86400000));
    const roomFee = msDiff * Number(adm.daily_rate);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("UPDATE admissions SET status = 'pulang', discharge_date = ? WHERE id = ?").run(dischargeDate, id);
      db.prepare("UPDATE rooms SET status = 'tersedia' WHERE id = ?").run(adm.room_id);
      upsertOpenInvoiceForPatient(db, adm.patient_id, null, { roomFee });
      db.exec('COMMIT');
      logActivity(auth.user, 'DISCHARGE_PATIENT', 'inpatient', id, `Pasien pulang dari kamar ${adm.room_number} (${msDiff} hari, Rp ${roomFee})`);
      sendJson(res, 200, { message: `Pasien dipulangkan. Biaya kamar ${msDiff} hari (Rp ${roomFee.toLocaleString('id-ID')}) ditambahkan ke tagihan.` });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  // === FARMASI (MEDICINES, PRESCRIPTIONS & ATOMIC DISPENSING) ===
  if (req.method === 'GET' && urlPath === '/api/medicines') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'apoteker', 'perawat']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rows = db.prepare('SELECT * FROM medicines ORDER BY name ASC').all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/medicines') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'apoteker']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const code = sanitizeText(body.medicineCode, 40);
    const name = sanitizeText(body.name, 120);
    const category = sanitizeText(body.category || 'Umum', 60);
    const unit = sanitizeText(body.unit || 'Strip', 30);
    const price = Number(body.price || 0);
    const stock = Number(body.stock || 0);
    const minStock = Number(body.minStock || 20);
    const expiryDate = sanitizeText(body.expiryDate || '2027-12-31', 20);

    if (!code || !name || price <= 0) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Kode obat, nama obat, dan harga valid wajib diisi.' });
      return true;
    }

    try {
      const info = db.prepare(
        'INSERT INTO medicines (medicine_code, name, category, unit, price, stock, min_stock, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(code, name, category, unit, price, stock, minStock, expiryDate);
      if (stock > 0) {
        db.prepare('INSERT INTO medicine_transactions (medicine_id, tx_type, quantity, unit_price, performed_by, notes) VALUES (?, ?, ?, ?, ?, ?)')
          .run(info.lastInsertRowid, 'IN', stock, price, auth.user.id, 'Stok awal obat baru');
      }
      logActivity(auth.user, 'CREATE_MEDICINE', 'pharmacy', code, `Obat ${name} (${code}) ditambahkan`);
      sendJson(res, 201, { id: info.lastInsertRowid, message: 'Obat berhasil ditambahkan.' });
    } catch (err) {
      sendJson(res, 409, { error: 'DUPLICATE_MEDICINE', message: err.message });
    }
    return true;
  }

  const medMatch = urlPath.match(/^\/api\/medicines\/(\d+)$/);
  if (req.method === 'PUT' && medMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'apoteker']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const id = Number(medMatch[1]);
    const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
    if (!existing) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Obat tidak ditemukan.' }); return true; }
    const body = await readJsonBody(req);
    const newStock = body.stock !== undefined ? Number(body.stock) : existing.stock;
    const diff = newStock - existing.stock;

    db.prepare(
      "UPDATE medicines SET name = ?, category = ?, price = ?, stock = ?, min_stock = ?, expiry_date = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(
      sanitizeText(body.name || existing.name, 120),
      sanitizeText(body.category || existing.category, 60),
      Number(body.price ?? existing.price),
      newStock,
      Number(body.minStock ?? existing.min_stock),
      sanitizeText(body.expiryDate || existing.expiry_date, 20),
      id
    );
    if (diff !== 0) {
      db.prepare('INSERT INTO medicine_transactions (medicine_id, tx_type, quantity, unit_price, performed_by, notes) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, diff > 0 ? 'IN' : 'OUT', Math.abs(diff), existing.price, auth.user.id, 'Penyesuaian stok farmasi');
    }
    logActivity(auth.user, 'UPDATE_MEDICINE', 'pharmacy', existing.medicine_code, `Stok/harga ${existing.name} diperbarui`);
    sendJson(res, 200, { message: 'Data obat berhasil diperbarui.' });
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/prescriptions') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'apoteker']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rxList = db.prepare(`
      SELECT rx.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name
      FROM prescriptions rx
      JOIN patients p ON p.id = rx.patient_id
      JOIN doctors d ON d.id = rx.doctor_id
      ORDER BY rx.id DESC
    `).all();
    const getItems = db.prepare(`
      SELECT pi.*, m.medicine_code, m.name AS medicine_name, m.price, m.stock AS current_stock, m.unit
      FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.prescription_id = ?
    `);
    for (const rx of rxList) {
      rx.items = getItems.all(rx.id);
    }
    sendJson(res, 200, { data: rxList });
    return true;
  }

  const dispenseMatch = urlPath.match(/^\/api\/prescriptions\/(\d+)\/dispense$/);
  if (req.method === 'POST' && dispenseMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'apoteker']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rxId = Number(dispenseMatch[1]);

    // Transaksi SQLite BEGIN IMMEDIATE menjamin eksekusi atomik anti over-dispensing!
    db.exec('BEGIN IMMEDIATE');
    try {
      const rx = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(rxId);
      if (!rx) {
        db.exec('ROLLBACK');
        sendJson(res, 404, { error: 'NOT_FOUND', message: 'Resep tidak ditemukan.' });
        return true;
      }
      if (rx.status !== 'PENDING') {
        db.exec('ROLLBACK');
        sendJson(res, 409, { error: 'ALREADY_DISPENSED', message: `Resep ${rx.prescription_no} sudah berstatus ${rx.status} (anti over-dispensing).` });
        return true;
      }

      const items = db.prepare(`
        SELECT pi.*, m.name AS medicine_name, m.stock, m.price
        FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id
        WHERE pi.prescription_id = ?
      `).all(rxId);

      let medicineFee = 0;
      for (const item of items) {
        if (item.stock < item.quantity) {
          db.exec('ROLLBACK');
          sendJson(res, 409, {
            error: 'INSUFFICIENT_STOCK',
            message: `Stok ${item.medicine_name} tidak cukup (tersisa ${item.stock}, dibutuhkan ${item.quantity}).`
          });
          return true;
        }
        medicineFee += Number(item.price) * Number(item.quantity);
      }

      const updStock = db.prepare("UPDATE medicines SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?");
      const insTx = db.prepare('INSERT INTO medicine_transactions (medicine_id, prescription_id, tx_type, quantity, unit_price, performed_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const item of items) {
        updStock.run(item.quantity, item.medicine_id);
        insTx.run(item.medicine_id, rxId, 'OUT', item.quantity, item.price, auth.user.id, `Dispensing ${rx.prescription_no}`);
      }

      db.prepare("UPDATE prescriptions SET status = 'DISPENSED', dispensed_at = datetime('now') WHERE id = ?").run(rxId);
      const mr = db.prepare('SELECT registration_id FROM medical_records WHERE id = ?').get(rx.medical_record_id);
      upsertOpenInvoiceForPatient(db, rx.patient_id, mr ? mr.registration_id : null, { medicineFee });
      db.exec('COMMIT');

      logActivity(auth.user, 'DISPENSE_RX', 'pharmacy', rx.prescription_no, `Pengeluaran obat atomik sukses (Rp ${medicineFee.toLocaleString('id-ID')})`);
      sendJson(res, 200, { message: `Resep ${rx.prescription_no} berhasil diproses secara atomik. Biaya obat masuk ke tagihan pasien.` });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  if (req.method === 'GET' && urlPath === '/api/medicine-transactions') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'apoteker']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const rows = db.prepare(`
      SELECT mt.*, m.medicine_code, m.name AS medicine_name, u.full_name AS actor_name
      FROM medicine_transactions mt
      JOIN medicines m ON m.id = mt.medicine_id
      LEFT JOIN users u ON u.id = mt.performed_by
      ORDER BY mt.id DESC LIMIT 50
    `).all();
    sendJson(res, 200, { data: rows });
    return true;
  }

  // === LABORATORIUM ===
  if (req.method === 'GET' && urlPath === '/api/lab-requests') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'perawat', 'petugas_lab', 'pasien']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    let rows;
    if (auth.user.role === 'pasien') {
      rows = db.prepare(`
        SELECT lr.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               res.result_summary, res.reference_range, res.validated_at, u.full_name AS validator_name
        FROM laboratory_requests lr
        JOIN patients p ON p.id = lr.patient_id
        JOIN doctors d ON d.id = lr.doctor_id
        LEFT JOIN laboratory_results res ON res.lab_request_id = lr.id
        LEFT JOIN users u ON u.id = res.validated_by
        WHERE lr.patient_id = ?
        ORDER BY lr.id DESC
      `).all(auth.user.linkedPatientId || -1);
    } else {
      rows = db.prepare(`
        SELECT lr.*, p.medical_record_no, p.full_name AS patient_name, d.full_name AS doctor_name,
               res.result_summary, res.reference_range, res.validated_at, u.full_name AS validator_name
        FROM laboratory_requests lr
        JOIN patients p ON p.id = lr.patient_id
        JOIN doctors d ON d.id = lr.doctor_id
        LEFT JOIN laboratory_results res ON res.lab_request_id = lr.id
        LEFT JOIN users u ON u.id = res.validated_by
        ORDER BY lr.id DESC
      `).all();
    }
    sendJson(res, 200, { data: rows });
    return true;
  }

  if (req.method === 'POST' && urlPath === '/api/lab-requests') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'dokter', 'petugas_lab']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const body = await readJsonBody(req);
    const patientId = Number(body.patientId);
    const doctorId = Number(body.doctorId || auth.user.linkedDoctorId || 1);
    const testType = sanitizeText(body.testType, 160);
    const labFee = Number(body.labFee || 125000);
    if (!patientId || !testType) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Pasien dan jenis pemeriksaan lab wajib diisi.' });
      return true;
    }

    const seq = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM laboratory_requests').get().nextId;
    const reqNo = `LAB-BW-${String(seq).padStart(3, '0')}`;
    const today = new Date().toISOString().slice(0, 10);

    const info = db.prepare('INSERT INTO laboratory_requests (request_no, patient_id, doctor_id, test_type, request_date, status, lab_fee) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(reqNo, patientId, doctorId, testType, today, 'menunggu', labFee);
    upsertOpenInvoiceForPatient(db, patientId, null, { labFee });
    logActivity(auth.user, 'CREATE_LAB_REQUEST', 'laboratory', reqNo, `Permintaan lab ${testType} untuk pasien ID ${patientId}`);
    sendJson(res, 201, { id: info.lastInsertRowid, requestNo: reqNo, message: 'Permintaan laboratorium berhasil dibuat.' });
    return true;
  }

  const labResMatch = urlPath.match(/^\/api\/lab-requests\/(\d+)\/result$/);
  if (req.method === 'POST' && labResMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'petugas_lab']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const reqId = Number(labResMatch[1]);
    const body = await readJsonBody(req);
    const resultSummary = sanitizeText(body.resultSummary, 500);
    const referenceRange = sanitizeText(body.referenceRange || 'Sesuai standar laboratorium RS Bhumi Waras', 250);
    if (!resultSummary) {
      sendJson(res, 400, { error: 'VALIDATION_ERROR', message: 'Hasil pemeriksaan laboratorium wajib diisi.' });
      return true;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare("INSERT OR REPLACE INTO laboratory_results (lab_request_id, result_summary, reference_range, validated_by, validated_at) VALUES (?, ?, ?, ?, datetime('now'))")
        .run(reqId, resultSummary, referenceRange, auth.user.id);
      db.prepare("UPDATE laboratory_requests SET status = 'tervalidasi' WHERE id = ?").run(reqId);
      db.exec('COMMIT');
      logActivity(auth.user, 'VALIDATE_LAB', 'laboratory', reqId, 'Hasil laboratorium diinput dan divalidasi');
      sendJson(res, 200, { message: 'Hasil pemeriksaan laboratorium berhasil divalidasi.' });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  // === PEMBAYARAN (INVOICES & PAYMENTS) ===
  if (req.method === 'GET' && urlPath === '/api/invoices') {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'kasir', 'pasien']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    let rows;
    if (auth.user.role === 'pasien') {
      rows = db.prepare(`
        SELECT i.*, p.medical_record_no, p.full_name AS patient_name, pay.payment_no, pay.method AS payment_method, pay.paid_at
        FROM invoices i
        JOIN patients p ON p.id = i.patient_id
        LEFT JOIN payments pay ON pay.invoice_id = i.id
        WHERE i.patient_id = ?
        ORDER BY i.id DESC
      `).all(auth.user.linkedPatientId || -1);
    } else {
      rows = db.prepare(`
        SELECT i.*, p.medical_record_no, p.full_name AS patient_name, pay.payment_no, pay.method AS payment_method, pay.paid_at
        FROM invoices i
        JOIN patients p ON p.id = i.patient_id
        LEFT JOIN payments pay ON pay.invoice_id = i.id
        ORDER BY i.id DESC
      `).all();
    }
    sendJson(res, 200, { data: rows });
    return true;
  }

  const payMatch = urlPath.match(/^\/api\/invoices\/(\d+)\/pay$/);
  if (req.method === 'POST' && payMatch) {
    const auth = authenticateRequest(req, ['super_admin', 'admin', 'kasir']);
    if (!auth.ok) { sendJson(res, auth.status, auth); return true; }
    const invId = Number(payMatch[1]);
    const body = await readJsonBody(req);
    const method = body.method === 'transfer' ? 'transfer' : 'tunai';

    const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invId);
    if (!inv) { sendJson(res, 404, { error: 'NOT_FOUND', message: 'Invoice tidak ditemukan.' }); return true; }
    if (inv.status === 'lunas') { sendJson(res, 409, { error: 'ALREADY_PAID', message: 'Invoice sudah berstatus LUNAS.' }); return true; }

    const seq = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM payments').get().nextId;
    const payNo = `PAY-BW-${String(seq).padStart(4, '0')}`;

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO payments (invoice_id, payment_no, amount, method, paid_by) VALUES (?, ?, ?, ?, ?)')
        .run(invId, payNo, inv.total_amount, method, auth.user.id);
      db.prepare("UPDATE invoices SET status = 'lunas' WHERE id = ?").run(invId);
      db.exec('COMMIT');
      logActivity(auth.user, 'PAYMENT_CONFIRMED', 'billing', inv.invoice_no, `Pembayaran ${method} sebesar Rp ${Number(inv.total_amount).toLocaleString('id-ID')}`);
      sendJson(res, 200, { paymentNo: payNo, message: `Pembayaran ${inv.invoice_no} berhasil dicatat (${method.toUpperCase()}).` });
    } catch (err) {
      db.exec('ROLLBACK');
      sendJson(res, 500, { error: 'DB_ERROR', message: err.message });
    }
    return true;
  }

  return false;
}

module.exports = { handleOperationsRoutes };
