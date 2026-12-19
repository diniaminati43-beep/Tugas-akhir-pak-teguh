import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

/**
 * Uji Konkuren Anti Over-Dispensing (PROB-02 / NFR-04)
 * Menembakkan 20 request paralel terhadap stok terbatas (OBT-LIMITED-10 = 10 unit).
 * Hasil yang diharapkan:
 *   - Tepat 10 request berhasil (200 OK)
 *   - Tepat 10 request ditolak terkendali (409 Conflict)
 *   - Sisa stok akhir = 0 (tidak pernah minus / over-dispensing)
 *
 * Jalankan: k6 run stress-test/k6_concurrency_overdispensing.js
 */
export const options = {
  scenarios: {
    concurrent_dispense: {
      executor: 'per-vu-iterations',
      vus: 20,
      iterations: 1,
      maxDuration: '15s'
    }
  }
};

const successCount = new Counter('dispense_success_200');
const conflictCount = new Counter('dispense_rejected_409');
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export function setup() {
  const docToken = http.post(`${BASE_URL}/api/auth/token`, JSON.stringify({
    userId: 'DOC-CONC',
    role: 'ROLE_DOCTOR'
  }), { headers: { 'Content-Type': 'application/json' } }).json('accessToken');

  const pharmToken = http.post(`${BASE_URL}/api/auth/token`, JSON.stringify({
    userId: 'PHARM-CONC',
    role: 'ROLE_PHARMACIST'
  }), { headers: { 'Content-Type': 'application/json' } }).json('accessToken');

  // Siapkan 20 resep berbeda yang masing-masing meminta 1 unit OBT-LIMITED-10 (stok awal = 10)
  const prescriptionIds = [];
  for (let i = 0; i < 20; i++) {
    const res = http.post(`${BASE_URL}/api/prescriptions`, JSON.stringify({
      patientId: `PAT-CONC-${i}`,
      items: [{ medicineCode: 'OBT-LIMITED-10', quantity: 1 }]
    }), {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docToken}`
      }
    });
    prescriptionIds.push(res.json('prescription.id'));
  }

  return { pharmToken, prescriptionIds };
}

export default function (data) {
  const rxId = data.prescriptionIds[__VU - 1];
  const res = http.post(
    `${BASE_URL}/api/prescriptions/${rxId}/dispense`,
    JSON.stringify({ idempotencyKey: `conc-${rxId}` }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.pharmToken}`
      }
    }
  );

  if (res.status === 200) successCount.add(1);
  if (res.status === 409) conflictCount.add(1);

  check(res, {
    'status is 200 or 409 (no 500 crash)': (r) => r.status === 200 || r.status === 409
  });
}

export function teardown(data) {
  const medRes = http.get(`${BASE_URL}/api/medicines`, {
    headers: { Authorization: `Bearer ${data.pharmToken}` }
  });
  const meds = medRes.json('data') || [];
  const limited = meds.find((m) => m.medicineCode === 'OBT-LIMITED-10');
  console.log(`Sisa stok akhir OBT-LIMITED-10: ${limited ? limited.availableQty : 'N/A'} (Harus >= 0, idealnya 0)`);
}
