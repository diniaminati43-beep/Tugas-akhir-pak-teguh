function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_e) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function upsertOpenInvoiceForPatient(db, patientId, registrationId, deltas = {}) {
  let inv = null;
  if (registrationId) {
    inv = db.prepare("SELECT * FROM invoices WHERE registration_id = ? AND status = 'belum_lunas' ORDER BY id DESC LIMIT 1").get(registrationId);
  }
  if (!inv) {
    inv = db.prepare("SELECT * FROM invoices WHERE patient_id = ? AND status = 'belum_lunas' ORDER BY id DESC LIMIT 1").get(patientId);
  }
  const cAdd = Number(deltas.consultationFee || 0);
  const aAdd = Number(deltas.actionFee || 0);
  const rAdd = Number(deltas.roomFee || 0);
  const mAdd = Number(deltas.medicineFee || 0);
  const lAdd = Number(deltas.labFee || 0);

  if (!inv) {
    const seq = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM invoices').get().nextId;
    const invNo = `INV-BW-${String(seq).padStart(4, '0')}`;
    const total = cAdd + aAdd + rAdd + mAdd + lAdd;
    const info = db.prepare(
      'INSERT INTO invoices (invoice_no, patient_id, registration_id, consultation_fee, action_fee, room_fee, medicine_fee, lab_fee, total_amount, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(invNo, patientId, registrationId || null, cAdd, aAdd, rAdd, mAdd, lAdd, total, 'belum_lunas');
    return info.lastInsertRowid;
  }

  const newC = Number(inv.consultation_fee) + cAdd;
  const newA = Number(inv.action_fee) + aAdd;
  const newR = Number(inv.room_fee) + rAdd;
  const newM = Number(inv.medicine_fee) + mAdd;
  const newL = Number(inv.lab_fee) + lAdd;
  const newTotal = newC + newA + newR + newM + newL;

  db.prepare(
    'UPDATE invoices SET consultation_fee = ?, action_fee = ?, room_fee = ?, medicine_fee = ?, lab_fee = ?, total_amount = ? WHERE id = ?'
  ).run(newC, newA, newR, newM, newL, newTotal, inv.id);
  return inv.id;
}

module.exports = { sendJson, readJsonBody, upsertOpenInvoiceForPatient };
