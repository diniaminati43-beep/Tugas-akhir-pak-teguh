# KONSEP, STORYBOARD & NASKAH VIDEO YOUTUBE (PERTEMUAN 15)
## Proyek Akhir PjBL ADPL — Redesain Arsitektur SIMRS & *E-Prescription* RS Bhumi Waras

Dokumen ini disusun sebagai panduan lengkap rekaman video *walkthrough* **durasi 13 menit** (memenuhi syarat wajib **10–15 menit**) untuk bobot penilaian **20% Video YouTube & Presentasi**.

---

## 1. Ketentuan & Metadata Upload YouTube
- **Status Visibilitas:** `Public` atau `Unlisted` (Terdaftar — jangan `Private` agar dosen bisa menilai!).
- **Format Judul Wajib:**
  `[PjBL ADPL UNISNU] Kelompok X - Redesain Arsitektur SIMRS RS Bhumi Waras`
  *(Ganti `X` dengan nomor kelompok Anda).*
- **Deskripsi YouTube (Siap Copy-Paste):**
  ```text
  Tugas Akhir PjBL Mata Kuliah Analisis dan Desain Perangkat Lunak (ADPL / 24TIF301)
  Program Studi Teknik Informatika — UNISNU Jepara
  Dosen Pengampu: Teguh Tamrin, S.Kom., M.Kom.

  Studi Kasus: Opsi B — Redesain Arsitektur SIMRS Multi-Platform & Modul E-Prescription Obat (Rumah Sakit Bhumi Waras)
  Skema Pengerjaan: Skema 2 (Minimal Backend + Proof of Concept + Stress Test k6)

  Anggota Kelompok:
  1. Dini Aminati Dewi — 251240001613
  2. Vina Ariyanti — 251240001650
  3. Muhammad Dani Prasetya — 251240001595
  4. Muhammad Hanif Abdillah — 251240001578

  Link Prototipe Figma: https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6
  Link Repositori GitHub: https://github.com/diniaminati43-beep/Tugas-akhir-pak-teguh

  Chapters:
  00:00 Pembukaan & Analisis Masalah RS Bhumi Waras
  02:00 Dokumen SRS & Use Case (FR, NFR, Traceability Matrix)
  04:15 Arsitektur IEEE 42010 & 3 Pilar Modularitas David Parnas
  06:45 Demo Prototipe UI/UX Figma (Mobile Mode & Desktop Mode)
  08:45 Walkthrough Skeleton/PoC Code & Audit Kualitas Kode
  10:45 Demo Live Stress Test & Concurrency Test (Grafana k6)
  12:20 Bonus Aplikasi HMS & Kesimpulan
  ```

---

## 2. Pembagian Peran Tim (Untuk 3–4 Mahasiswa)
| Peran Pembicara | Anggota | Bagian yang Dipresentasikan |
| :--- | :--- | :--- |
| **Speaker 1 (Moderator & Analis SRS)** | Dini Aminati Dewi (`251240001613`) | Pembukaan, profil RS Bhumi Waras, 3 masalah teknis (`PROB-01` s.d. `PROB-03`), SRS (`FR`, `NFR`, *Use Case*, RTM), dan penutup. |
| **Speaker 2 (Arsitek Sistem)** | Vina Ariyanti (`251240001650`) | Standar IEEE 42010, *Component & Deployment Diagram*, *Provided/Required Interfaces*, dan 3 Pilar David Parnas. |
| **Speaker 3 (UI/UX Designer)** | Muhammad Dani Prasetya (`251240001595`) | *Brand Guidelines* RS Bhumi Waras (dominan putih) & demo interaktif *Play Prototype* Figma (`Mobile Mode` & `Desktop Mode`). |
| **Speaker 4 (Backend & QA Engineer)** | Muhammad Hanif Abdillah (`251240001578`) | *Walkthrough* kode `backend-poc/` (*Facade*, *Repository*, *Observer*), hasil audit kode, dan demo langsung `k6` di terminal (+ sekilas web HMS). |

*(Pembagian peran pembicara di atas dapat disesuaikan kembali sesuai kesepakatan tim.)*

---

## 3. Persiapan Layar Sebelum Tekan *Record* (Checklist 2 Menit)
Agar rekaman mengalir mulus tanpa *loading* atau tab berantakan, susun jendela & tab berikut sebelum merekam (rekam di resolusi **1080p 30fps** dengan OBS Studio / Zoom / Loom):
1. **Browser Tab 1:** Laporan Word ([Laporan_Paper_IEEE_RS_Bhumi_Waras.docx](Laporan_Paper_IEEE_RS_Bhumi_Waras.docx) atau PDF) + folder `assets/diagrams/` terbuka untuk menampilkan gambar besar.
2. **Browser Tab 2:** File SRS ([01_SRS_SIMRS_E-Prescription.md](01_SRS_SIMRS_E-Prescription.md)) & Arsitektur ([02_Arsitektur_IEEE42010_Parnas_SIMRS.md](02_Arsitektur_IEEE42010_Parnas_SIMRS.md)) di VS Code Preview.
3. **Browser Tab 3:** Figma (`https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6`) sudah terbuka di page `01 — Mobile Mode` dan `02 — Desktop Mode`.
4. **VS Code:** Buka folder `D:\Tugas Akhir Pak Teguh\backend-poc\src\` dengan tab file siap klik: `EPrescriptionFacade.js`, `InventoryRepository.js`, `InventoryService.js`, `DomainEventBus.js`, `BillingService.js`, dan `audit/AUDIT_KUALITAS_KODE.md`.
5. **Terminal PowerShell (2 Tab/Split):**
   - Terminal Kiri (jalankan PoC API pada port `3001` agar tidak bentrok dengan HMS port `3000`):
     ```powershell
     $env:PATH = 'C:\Program Files\nodejs;C:\Program Files\k6;' + $env:PATH
     $env:PORT = '3001'
     cd "D:\Tugas Akhir Pak Teguh\backend-poc"
     node src/server.js
     ```
   - Terminal Kanan (siap ketik `k6` untuk demo live):
     ```powershell
     $env:PATH = 'C:\Program Files\nodejs;C:\Program Files\k6;' + $env:PATH
     cd "D:\Tugas Akhir Pak Teguh"
     ```
6. **Browser Tab 4 (Bonus):** Aplikasi penuh HMS `http://localhost:3000` (login `dokter` / `apoteker`).

---

## 4. Storyboard & Naskah Bicara Menit-per-Menit (Total ~13 Menit)

### Segmen 1 (00:00 – 02:00) | Pembukaan & Analisis Masalah — *Speaker 1*
- **Tampilan Layar:** Tampilkan kamera tim (atau *title slide* / halaman judul Laporan) lalu buka tabel masalah di `01_SRS_SIMRS_E-Prescription.md`.
- **Naskah Bicara:**
  > *"Assalamualaikum warahmatullahi wabarakatuh. Kami dari Kelompok [X] Program Studi Teknik Informatika UNISNU Jepara akan mempresentasikan tugas akhir PjBL mata kuliah Analisis dan Desain Perangkat Lunak yang diampu oleh Bapak Teguh Tamrin, S.Kom., M.Kom.*
  > *Kami memilih Studi Kasus Opsi B pada domain Rumah Sakit, yaitu Redesain Arsitektur SIMRS Multi-Platform dan Modul E-Prescription Obat pada Rumah Sakit Bhumi Waras, dengan Skema 2: Model-Centric disertai Minimal Backend Proof of Concept dan pengujian beban k6.*
  > *Ada tiga permasalahan kritis yang harus kami selesaikan: pertama (`PROB-01`), sistem mengalami crash saat beban puncak 5.000 pengguna di apotek dan pendaftaran; kedua (`PROB-02`), terjadi over-dispensing atau stok obat terpotong ganda akibat race condition; ketiga (`PROB-03`), perubahan struktur tabel basis data stok obat selalu memicu error pada modul billing karena tight coupling."*

---

### Segmen 2 (02:00 – 04:15) | Spesifikasi Kebutuhan (SRS) — *Speaker 1*
- **Tampilan Layar:** Scroll `01_SRS_SIMRS_E-Prescription.md` (Bagian FR, NFR, Traceability Matrix) dan tampilkan `assets/diagrams/fig1_use_case.png` (*Use Case Diagram*).
- **Naskah Bicara:**
  > *"Pada Minggu Pertama, kami menyusun dokumen SRS berstandar IEEE 29148. Kebutuhan fungsional utama kami bagi menjadi `FR-01` pembuatan E-Prescription multi-platform dengan `idempotency_key`, `FR-02` pemotongan stok atomik oleh Apoteker untuk mencegah over-dispensing, dan `FR-03` sinkronisasi tagihan ke modul Billing melalui event DTO terpisah.*
  > *Pada gambar Use Case ini, tampak empat aktor—Dokter, Apoteker, Petugas Billing, dan Admin—di mana seluruh aksi kritis wajib melewati autentikasi OAuth2/JWT (`UC-00`).*
  > *Untuk Kebutuhan Non-Fungsional (`NFR-01` s.d. `NFR-06`), kami menetapkan target terukur: throughput minimal 300 RPS, latency p95 maksimal 1,5 detik, 0 kasus over-dispensing, modularitas David Parnas, serta konsistensi tampilan UI dominan putih RS Bhumi Waras. Semua kebutuhan ini dipetakan ke Requirements Traceability Matrix hingga ke bukti ujinya."*

---

### Segmen 3 (04:15 – 06:45) | Arsitektur IEEE 42010 & 3 Pilar David Parnas — *Speaker 2*
- **Tampilan Layar:** Buka `assets/diagrams/fig2_component_ieee42010.png` (*Component Diagram*), tabel *Provided/Required Interfaces* di `02_Arsitektur_IEEE42010_Parnas_SIMRS.md`, lalu `assets/diagrams/fig3_deployment.png` (*Deployment Diagram*).
- **Naskah Bicara:**
  > *"Masuk ke Minggu Kedua, kami merancang arsitektur berstandar ISO/IEC/IEEE 42010. Pada Component Diagram ini, klien Web dan Mobile melewati API Gateway dan middleware JWT menuju `EPrescriptionFacade`. Setiap komponen berkomunikasi hanya melalui kontrak Provided dan Required Interface.*
  > *Di sini kami menerapkan 3 Pilar Modularitas David Parnas. Pertama, Information Hiding: struktur tabel stok obat disembunyikan sepenuhnya di dalam `InventoryRepository`. Kedua, High Cohesion: `PrescriptionService`, `InventoryService`, dan `BillingService` masing-masing fokus pada satu tanggung jawab. Ketiga, Low Coupling: modul Farmasi tidak memanggil modul Billing secara langsung, melainkan menerbitkan event ke `DomainEventBus` berisi `BillingDTO`. Jadi meski struktur DB stok diubah, modul Billing 0% terdampak.*
  > *Untuk mengatasi beban puncak 5.000 pengguna, Deployment Diagram kami menerapkan klaster API stateless di belakang Load Balancer, Redis Lock/Cache untuk penguncian atomik dan caching katalog cepat, serta pemisahan Primary DB dan Read Replica."*

---

### Segmen 4 (06:45 – 08:45) | Demo Prototipe Figma (Mobile & Desktop Mode) — *Speaker 3*
- **Tampilan Layar:** Buka Figma (`eQByh4Hi0Afj40WgjOSpL6`). Tunjukkan sebentar Page `00 — Design System`, lalu jalankan *Play Prototype* pada `01 — Mobile Mode (375x812)` dan `02 — Desktop Mode (1440x900)`.
- **Naskah Bicara:**
  > *"Pada Minggu Ketiga, kami merancang prototipe UI/UX di Figma mengikuti Brand Guidelines Rumah Sakit Bhumi Waras dengan dominan warna putih 60%, Deep Navy 20%, Teal 12%, dan Lime Green 8%.*
  > *Di Figma, Mobile Mode dan Desktop Mode kami pisahkan ke dalam dua page berbeda. Pertama pada Mobile Mode (7 layar), kita bisa melihat alur Login OAuth2/JWT, Beranda Dokter, formulir Buat E-Resep, Katalog & Master Stok, Unit Farmasi dengan indikator Atomic Lock, Modul Billing Observer, hingga Profil & Audit Metrik k6.*
  > *Berikutnya pada Desktop Mode (6 layar), seluruh fitur tersebut hadir dalam tampilan portal web responsif lengkap dengan tab navigasi antarmuka Dokter, Apoteker, Admin Stok, Kasir Billing, dan halaman Audit Kinerja."*

---

### Segmen 5 (08:45 – 10:45) | Walkthrough Kode Pola Desain & Audit Kualitas — *Speaker 4*
- **Tampilan Layar:** Buka VS Code pada `backend-poc/src/`. Klik bergantian: `EPrescriptionFacade.js`, `InventoryRepository.js`, `InventoryService.js`, `DomainEventBus.js`, `BillingService.js`, lalu `audit/AUDIT_KUALITAS_KODE.md`.
- **Naskah Bicara:**
  > *"Sekarang kita lihat realisasi kode PoC di VS Code. Di `EPrescriptionFacade.js`, pola Facade menyediakan satu pintu orkestrasi untuk pembuatan dan penebusan resep.*
  > *Di `InventoryRepository.js`, kita lihat bukti nyata Information Hiding: data stok disimpan dalam field privat `#internalStockTable` dengan kolom internal `stock_on_hand` dan `batch_lot` yang tidak bisa diakses modul luar.*
  > *Di `InventoryService.js`, metode `deductStockAtomic` memakai `#withAtomicLock` berbasis antrean mutex per resep dan per kode obat serta `idempotencyKey`. Jika stok sudah habis atau resep sudah berstatus `DISPENSED`, request kedua langsung ditolak dengan `409 Conflict`.*
  > *Setelah sukses, `DomainEventBus.js` menerbitkan event ke `BillingService.js` (pola Observer). Perhatikan di `BillingService.js` sama sekali tidak ada `require` ke `InventoryRepository`.*
  > *Kami juga menjalankan audit kualitas kode statis (`audit/AUDIT_KUALITAS_KODE.md`): seluruh 11 berkas lulus pengecekan sintaks, total 610 baris kode efektif, dan rata-rata kompleksitas siklomatik 4,91 yang sangat sehat."*

---

### Segmen 6 (10:45 – 12:20) | Demo Live Stress Test & Concurrency Test (k6) — *Speaker 4*
- **Tampilan Layar:** Buka 2 tab PowerShell. Pastikan `node src/server.js` berjalan di port `3001`, lalu jalankan dua perintah k6 di terminal kanan!
- **Perintah yang Dijalankan di Video:**
  1. Uji Konkurensi Anti *Over-Dispensing*:
     ```powershell
     k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_concurrency_overdispensing.js
     ```
  2. Uji Beban Puncak (`350 iters/s`):
     ```powershell
     k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_load_test.js
     ```
- **Naskah Bicara:**
  > *"Berikutnya kita uji langsung server PoC menggunakan Grafana k6.*
  > *Pertama, uji konkurensi: kami menembakkan 20 Virtual Users secara paralel terhadap obat stok terbatas 10 unit (`OBT-LIMITED-10`). Terlihat di terminal, tepat 10 transaksi berhasil `200 OK`, 10 transaksi ditolak aman `409 Conflict`, dan sisa stok akhir tepat `0` — nol kasus over-dispensing.*
  > *Kedua, uji beban puncak selama 35 detik dengan ramping rate hingga 350 iterasi per detik. Hasilnya: 15.750 HTTP requests terkirim dengan throughput rata-rata sekitar 449 RPS (jauh melampaui syarat 300 RPS), error rate 0,00%, dan latency p95 di kisaran di bawah 5 milidetik — sangat jauh di bawah batas maksimal 1,5 detik (`1.500 ms`)."*

---

### Segmen 7 (12:20 – 13:00) | Bonus Demo Sistem Penuh & Penutup — *Speaker 1*
- **Tampilan Layar:** Buka sekilas `http://localhost:3000` (HMS penuh 9 role + 20 tabel SQLite) lalu kembali ke halaman judul Laporan Paper IEEE.
- **Naskah Bicara:**
  > *"Sebagai pengembangan lanjutan, kami juga membangun implementasi HMS penuh di `localhost:3000` dengan 9 role pengguna dan 20 tabel relasional.*
  > *Kesimpulannya, redesain arsitektur berbasis IEEE 42010, modularitas David Parnas, pola Facade-Repository-Observer, dan penguncian atomik berhasil menyelesaikan ketiga permasalahan di RS Bhumi Waras secara terukur. Terima kasih atas perhatiannya, wassalamualaikum warahmatullahi wabarakatuh."*
