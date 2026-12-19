# HASIL PENGUJIAN EMPIRIS STRESS TEST & CONCURRENCY (k6)
## SIMRS & Modul *E-Prescription* — Rumah Sakit Bhumi Waras

Pengujian dijalankan langsung terhadap backend PoC (`node src/server.js` pada `http://localhost:3000`) menggunakan **Grafana k6**.

---

## 1. Uji Konkurensi Anti *Over-Dispensing* (`k6_concurrency_overdispensing.js`)
- **Skenario:** 20 *Virtual Users* (VUs) mengirim permintaan `POST /api/prescriptions/:id/dispense` secara paralel terhadap obat stok terbatas `OBT-LIMITED-10` (stok awal = `10` unit, masing-masing resep meminta `1` unit).
- **Hasil Terukur:**
  - `dispense_success_200`: **10 transaksi**
  - `dispense_rejected_409`: **10 transaksi** (ditolak terkendali dengan `409 Conflict`)
  - `Sisa stok akhir OBT-LIMITED-10`: **0** (tidak pernah minus / **0 *over-dispensing***)
  - `checks_succeeded`: **100.00%** (20 dari 20 check lulus, tidak ada HTTP 500)
  - `http_req_duration`: `avg = 2.22 ms`, `p(95) = 5.25 ms`

---

## 2. Uji Beban Puncak (*Load Test*) (`k6_load_test.js`)
- **Skenario:** `ramping-arrival-rate` selama 35 detik hingga target `350 iterations/s` (setara ~700 HTTP requests/s untuk alur buat resep + *dispense* atomik).
- **Hasil Terukur:**
  - Total Request (`http_reqs`): **15.750 requests** (rata-rata **449.69 RPS**, melampaui syarat `NFR-01: 300+ RPS`)
  - Total Iterasi Selesai: **7.874 iterasi** (puncak `349.62 iters/s` pada detik ke-30)
  - `checks_succeeded`: **100.00%** (15.748 dari 15.748 check lulus)
  - `http_req_failed`: **0.00%** (0 dari 15.750 request gagal; syarat `< 1%` **LULUS**)
  - `http_req_duration`: `avg = 644.13 µs`, `med = 532.35 µs`, `max = 16.59 ms`, **`p(95) = 1.94 ms`** (jauh di bawah batas `NFR-02: <= 1.500 ms` **LULUS**)
