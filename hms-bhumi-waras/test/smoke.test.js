const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;

async function req(method, urlPath, token, body) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const ct = res.headers.get('Content-Type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

async function run() {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timeout')), 8000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve();
      }
    });
    proc.stderr.on('data', (d) => process.stderr.write(d));
  });

  try {
    // 1. Health & HTML UI
    const health = await req('GET', '/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'UP');

    const home = await req('GET', '/');
    assert.strictEqual(home.status, 200);
    assert.ok(home.data.includes('RUMAH SAKIT BHUMI WARAS'));

    // 2. Login all 9 roles
    const tokens = {};
    for (const uname of ['superadmin', 'admin', 'dokter', 'perawat', 'resepsionis', 'apoteker', 'lab', 'kasir', 'pasien']) {
      const login = await req('POST', '/api/auth/login', null, { identifier: uname, password: 'bhumiwaras123' });
      assert.strictEqual(login.status, 200, `Login failed for ${uname}`);
      assert.ok(login.data.token, `Missing token for ${uname}`);
      tokens[uname] = login.data.token;
    }
    console.log('✓ All 9 role logins passed');

    // 3. RBAC negative checks
    const forbiddenMr = await req('POST', '/api/medical-records', tokens.kasir, { patientId: 1, chiefComplaint: 'x', diagnosisName: 'y' });
    assert.strictEqual(forbiddenMr.status, 403);
    const forbiddenDispense = await req('POST', '/api/prescriptions/2/dispense', tokens.resepsionis);
    assert.strictEqual(forbiddenDispense.status, 403);
    console.log('✓ RBAC boundary checks passed');

    // 4. Duplicate NIK prevention + Registration + Queue
    const dupPat = await req('POST', '/api/patients', tokens.resepsionis, {
      nik: '3320014506900001',
      fullName: 'Duplicate Test',
      gender: 'P',
      birthDate: '1990-01-01',
      phone: '08123',
      address: 'Jepara'
    });
    assert.strictEqual(dupPat.status, 409);

    const uniqueNik = '332009' + String(Date.now()).slice(-10);
    const newPat = await req('POST', '/api/patients', tokens.resepsionis, {
      nik: uniqueNik,
      fullName: 'Pasien Uji Terintegrasi',
      gender: 'L',
      birthDate: '1992-05-10',
      phone: '081299988877',
      address: 'Jl. Jepara Raya No. 99'
    });
    assert.strictEqual(newPat.status, 201);
    const patId = newPat.data.data.id;

    const newReg = await req('POST', '/api/registrations', tokens.resepsionis, {
      patientId: patId,
      doctorId: 1,
      serviceType: 'rawat_jalan',
      complaint: 'Demam uji sistem'
    });
    assert.strictEqual(newReg.status, 201);
    assert.ok(newReg.data.data.queueNumber);

    // 5. Medical record + Prescription -> Atomic Dispense (once 200, twice 409)
    const mrRes = await req('POST', '/api/medical-records', tokens.dokter, {
      patientId: patId,
      registrationId: newReg.data.data.id,
      chiefComplaint: 'Demam tinggi',
      icd10Code: 'J06.9',
      diagnosisName: 'ISPA',
      actionFee: 50000,
      prescriptionItems: [{ medicineId: 1, quantity: 1, dosage: '3x1' }]
    });
    assert.strictEqual(mrRes.status, 201);
    assert.ok(mrRes.data.prescriptionNo);

    const rxList = await req('GET', '/api/prescriptions', tokens.apoteker);
    const createdRx = rxList.data.data.find((r) => r.prescription_no === mrRes.data.prescriptionNo);
    assert.ok(createdRx);

    const disp1 = await req('POST', `/api/prescriptions/${createdRx.id}/dispense`, tokens.apoteker);
    assert.strictEqual(disp1.status, 200);
    const disp2 = await req('POST', `/api/prescriptions/${createdRx.id}/dispense`, tokens.apoteker);
    assert.strictEqual(disp2.status, 409);
    console.log('✓ Atomic prescription dispensing (200 then 409) passed');

    // 6. Billing check & payment
    const invRes = await req('GET', '/api/invoices', tokens.kasir);
    const openInv = invRes.data.data.find((i) => i.patient_id === patId && i.status === 'belum_lunas');
    assert.ok(openInv && openInv.total_amount > 0);
    const payRes = await req('POST', `/api/invoices/${openInv.id}/pay`, tokens.kasir, { method: 'transfer' });
    assert.strictEqual(payRes.status, 200);

    // 7. Standards & Reports & Backup
    const fhir = await req('GET', '/api/standards/fhir-preview', tokens.dokter);
    assert.strictEqual(fhir.status, 200);
    assert.strictEqual(fhir.data.data.resourceType, 'Bundle');

    const csv = await req('GET', '/api/reports?type=revenue&format=csv', tokens.admin);
    assert.strictEqual(csv.status, 200);
    assert.ok(csv.data.includes('invoice_no'));

    // Cleanup test patient's records? Keep DB clean by deleting test database or leaving test smoke verified!
    console.log('✓ Billing, FHIR preview, and CSV report passed');
    console.log('ALL SMOKE TESTS PASSED!');
  } finally {
    proc.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
