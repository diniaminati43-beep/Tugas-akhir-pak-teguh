# PANDUAN EKSEKUSI MINGGU 3 (PROTOTIPE, PoC API, STRESS TEST k6 & VIDEO)
## SIMRS Multi-Platform & Modul *E-Prescription* — Rumah Sakit Bhumi Waras

Panduan ini membantu kelompok menjalankan seluruh artefak Minggu 3 (Pertemuan 13) dan menyiapkan rekaman video *walkthrough* YouTube (Pertemuan 15).

---

## 1. Prototipe UI/UX Multi-Platform (Dominan Putih)
- Buka file [`prototype/index.html`](prototype/index.html) langsung di browser (Chrome/Edge).
- Prototipe sudah menerapkan *Brand Guide* **RS Bhumi Waras** (**White 60%**, **Deep Navy `#004080` 20%**, **Teal `#43A88B` 12%**, **Lime Green `#ADE88B` 8%**) serta memiliki 4 simulasi interaktif:
  1. **Web: Dokter** — membuat & mengirim *E-Prescription* (`FR-01`).
  2. **Web: Farmasi** — memproses *dispensing* atomik & tombol **"Simulasi 2 Request Bersamaan"** untuk membuktikan `0 over-dispensing` (`FR-02`).
  3. **Web: Billing** — menampilkan invoice yang otomatis terbit lewat pola **Observer** tanpa menyentuh tabel stok (`FR-03`).
  4. **Mobile App: Dokter** — tampilan layar smartphone (`375px`) untuk memenuhi syarat **Multi-Platform Web & Mobile**.
- **Prototipe Figma Resmi (Sudah Jadi):** `https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6` — terdiri dari 3 page terpisah: `00 — Design System`, `01 — Mobile Mode (375x812)` (7 layar), dan `02 — Desktop Mode (1440x900)` (6 layar) dengan *Prototype flow* aktif. Screenshot tersimpan di `assets/screenshots/`.

---

## 2. Instalasi Singkat & Menjalankan Backend PoC (Tanpa `npm install`)
Backend PoC di [`backend-poc/`](backend-poc/) ditulis menggunakan modul bawaan Node.js (`http`, `crypto`) sehingga **tidak membutuhkan `npm install`**.

### Langkah A: Pasang Node.js dan k6 (Jika Belum Terpasang)
Buka **PowerShell** (atau Windows Terminal) lalu jalankan:
```powershell
winget install OpenJS.NodeJS.LTS
winget install GrafanaLabs.k6
```
*(Tutup lalu buka ulang terminal setelah instalasi agar perintah `node` dan `k6` dikenali.)*

### Langkah B: Jalankan Server PoC Backend
```powershell
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
$env:PORT = '3001'
cd "D:\Tugas Akhir Pak Teguh\backend-poc"
node src/server.js
```
*(Gunakan port `3001` jika port `3000` sedang dipakai oleh aplikasi penuh `hms-bhumi-waras`.)*

### Langkah C: Jalankan Pengujian Beban & Konkurensi (Terminal Kedua)
1. **Uji Konkuren Anti *Over-Dispensing* (`PROB-02` / `NFR-04`):**
   ```powershell
   $env:PATH = 'C:\Program Files\k6;' + $env:PATH
   cd "D:\Tugas Akhir Pak Teguh"
   k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_concurrency_overdispensing.js
   ```
   *Hasil terukur:* Dari 20 permintaan paralel terhadap stok `OBT-LIMITED-10` (10 unit), tepat **10 berhasil (`200 OK`)** dan **10 ditolak (`409 Conflict`)**, dengan sisa stok akhir **`0`** (**0 *over-dispensing***, `p(95) = 5.25 ms`).

2. **Uji Beban *Throughput* & *Latency* (`PROB-01` / `NFR-01`, `NFR-02`):**
   ```powershell
   k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_load_test.js
   ```
   *Hasil terukur:* **15.750 requests** dalam 35 detik, throughput rata-rata **449.69 RPS** (`>= 300 RPS`), **`p(95) = 1.94 ms`** (`<= 1.500 ms`), dan `http_req_failed` **`0.00%`** (lihat [HASIL_UJI_BEBAN_K6.md](stress-test/HASIL_UJI_BEBAN_K6.md)).

---

## 3. Cara Membuktikan *Information Hiding* (David Parnas) di Kode
Saat presentasi di video YouTube atau audit kode:
1. Buka [`backend-poc/src/repositories/InventoryRepository.js`](backend-poc/src/repositories/InventoryRepository.js) dan tunjukkan field privat `#internalStockTable` dengan kolom internal `stock_on_hand` & `batch_lot`.
2. Tunjukkan [`backend-poc/src/services/BillingService.js`](backend-poc/src/services/BillingService.js) yang **sama sekali tidak mengimpor** `InventoryRepository`—ia hanya menerima `BillingDTO` dari [`DomainEventBus.js`](backend-poc/src/events/DomainEventBus.js).
3. Jelaskan bahwa mengubah nama kolom internal `stock_on_hand` di `InventoryRepository.js` tidak akan menyebabkan error di `BillingService.js` (`PROB-03` tuntas).

---

## 4. Susunan Presentasi Video YouTube (10–15 Menit — Pertemuan 15)
- **Format Judul Video:** `[PjBL ADPL UNISNU] Kelompok X - Redesain Arsitektur SIMRS RS Bhumi Waras`
- **Status Upload:** `Public` atau `Unlisted` pada channel YouTube pribadi anggota kelompok.
- **Pembagian Durasi:**
  1. **00:00 – 02:00:** Pembukaan, perkenalan tim, profil studi kasus **RS Bhumi Waras**, dan 3 masalah utama (`PROB-01` s.d. `PROB-03`).
  2. **02:00 – 04:30:** Penjelasan Dokumen **SRS** (`FR-01` s.d. `FR-03`, `NFR-01` s.d. `NFR-06`, *Use Case*, dan *Traceability Matrix*).
  3. **04:30 – 07:30:** Penjelasan **Arsitektur IEEE 42010** (StarUML *Component* & *Deployment Diagram*) + **3 Pilar David Parnas** (*Information Hiding*, *High Cohesion*, *Low Coupling*).
  4. **07:30 – 10:00:** Demo **Prototipe UI/UX Web & Mobile** (RS Bhumi Waras dominan putih) + walkthrough **Skeleton/PoC Code** (*Facade*, *Repository*, *Observer*).
  5. **10:00 – 13:30:** Demo langsung menjalankan **k6 Stress Test** & **Concurrency Test** di terminal + pembacaan metrik `RPS` dan `p(95) <= 1.5s`.
  6. **13:30 – 15:00:** Kesimpulan & penutup.
