import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Uji Beban (Stress Test) SIMRS RS Bhumi Waras — Minggu 3
 * Membuktikan NFR-01 (Throughput >= 300 RPS) dan NFR-02 (Latency p95 <= 1.5 detik).
 *
 * Jalankan: k6 run stress-test/k6_load_test.js
 */
export const options = {
  scenarios: {
    peak_pharmacy_load: {
      executor: 'ramping-arrival-rate',
      startRate: 100,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 400,
      stages: [
        { target: 200, duration: '10s' }, // Pemanasan ke 200 RPS
        { target: 350, duration: '20s' }, // Puncak > 300 RPS (NFR-01)
        { target: 0, duration: '5s' }     // Pendinginan
      ]
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<=1500'], // NFR-02: Latency p95 <= 1.5 detik
    http_req_failed: ['rate<0.01']      // Error rate < 1%
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export function setup() {
  const docRes = http.post(`${BASE_URL}/api/auth/token`, JSON.stringify({
    userId: 'DOC-001',
    role: 'ROLE_DOCTOR'
  }), { headers: { 'Content-Type': 'application/json' } });

  const pharmRes = http.post(`${BASE_URL}/api/auth/token`, JSON.stringify({
    userId: 'PHARM-001',
    role: 'ROLE_PHARMACIST'
  }), { headers: { 'Content-Type': 'application/json' } });

  return {
    doctorToken: docRes.json('accessToken'),
    pharmacistToken: pharmRes.json('accessToken')
  };
}

export default function (data) {
  const uniqueKey = `k6-${__VU}-${__ITER}-${Date.now()}`;

  // 1. Dokter membuat E-Prescription (FR-01)
  const createRes = http.post(
    `${BASE_URL}/api/prescriptions`,
    JSON.stringify({
      patientId: `PAT-${__VU}`,
      items: [{ medicineCode: 'OBT-AMX-500', quantity: 1 }],
      idempotencyKey: `create-${uniqueKey}`
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.doctorToken}`
      }
    }
  );

  check(createRes, {
    'create prescription status 201': (r) => r.status === 201
  });

  const rxId = createRes.json('prescription.id');
  if (!rxId) return;

  // 2. Apoteker memproses dispensing atomik (FR-02 -> memicu Observer Billing FR-03)
  const dispenseRes = http.post(
    `${BASE_URL}/api/prescriptions/${rxId}/dispense`,
    JSON.stringify({ idempotencyKey: `dispense-${uniqueKey}` }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.pharmacistToken}`
      }
    }
  );

  check(dispenseRes, {
    'dispense status 200': (r) => r.status === 200
  });

  sleep(0.01);
}
