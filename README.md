# Redesain Arsitektur SIMRS & *E-Prescription* Obat — Rumah Sakit Bhumi Waras
**Tugas Akhir PjBL Mata Kuliah Analisis dan Desain Perangkat Lunak (ADPL / `24TIF301`) — UNISNU Jepara**

- **Dosen Pengampu:** Teguh Tamrin, S.Kom., M.Kom.
- **Studi Kasus:** Opsi B — Rumah Sakit Bhumi Waras (SIMRS Multi-Platform & Modul *E-Prescription*)
- **Skema Pengerjaan:** Skema 2 — Model-Centric + Minimal Backend *Proof of Concept* (PoC) + *Stress Test* (Grafana k6)

## Anggota Kelompok
1. **Dini Aminati Dewi** (`251240001613`)
2. **Vina Ariyanti** (`251240001650`)
3. **Muhammad Dani Prasetya** (`251240001595`)
4. **Muhammad Hanif Abdillah** (`251240001578`)

## Struktur Repositori
- [`00_Brand_Design_Tokens.md`](00_Brand_Design_Tokens.md) — Panduan identitas visual dominan putih RS Bhumi Waras.
- [`01_SRS_SIMRS_E-Prescription.md`](01_SRS_SIMRS_E-Prescription.md) — Dokumen SRS (`FR-01`–`FR-03`, `NFR-01`–`NFR-06`, *Use Case*, RTM).
- [`02_Arsitektur_IEEE42010_Parnas_SIMRS.md`](02_Arsitektur_IEEE42010_Parnas_SIMRS.md) — Cetak biru arsitektur IEEE 42010 & 3 Pilar Modularitas David Parnas.
- [`03_Panduan_Minggu3_Figma_PoC_k6.md`](03_Panduan_Minggu3_Figma_PoC_k6.md) — Panduan eksekusi prototipe, PoC API, dan uji beban k6.
- [`04_Konsep_Naskah_Video_YouTube.md`](04_Konsep_Naskah_Video_YouTube.md) — Konsep, storyboard, & naskah presentasi video YouTube.
- [`backend-poc/`](backend-poc/) — Minimal Backend PoC menerapkan pola **Facade**, **Repository (*Information Hiding*)**, **Observer**, *Atomic Lock*, dan *Stateless JWT + RBAC*.
- [`stress-test/`](stress-test/) — Skrip & hasil uji beban Grafana k6 (`449,69 RPS`, `p(95) = 1,94 ms`, `0 over-dispensing`).
- [`audit/`](audit/) — Skrip & laporan audit kualitas kode statis + verifikasi pilar Parnas.
- [`hms-bhumi-waras/`](hms-bhumi-waras/) — Implementasi penuh Web App HMS RS Bhumi Waras (12 modul, 9 role, 20 tabel SQLite).
- [`staruml/`](staruml/) — Model proyek StarUML (`.mdj`) berisi *Use Case*, *Component*, dan *Deployment Diagram*.
- [`slides/`](slides/) — Dek slide presentasi interaktif (9 slide).
- [`assets/`](assets/) — Diagram arsitektur PNG & tangkapan layar Figma.
- [`Laporan_Paper_IEEE_RS_Bhumi_Waras.docx`](Laporan_Paper_IEEE_RS_Bhumi_Waras.docx) & [`Laporan_Akhir_ADPL_RS_Bhumi_Waras_APA7.docx`](Laporan_Akhir_ADPL_RS_Bhumi_Waras_APA7.docx) — Laporan akhir lengkap beserta [`Referensi_Mendeley_APA7.ris`](Referensi_Mendeley_APA7.ris).

## Tautan Prototipe Figma
- **Figma Design (Mobile Mode & Desktop Mode terpisah):** https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6

## Cara Menjalankan Cepat
1. **Jalankan Backend PoC (untuk uji k6 di port `3001`):**
   ```powershell
   cd backend-poc
   $env:PORT = '3001'
   node src/server.js
   ```
2. **Jalankan Stress Test Grafana k6:**
   ```powershell
   k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_concurrency_overdispensing.js
   k6 run -e BASE_URL=http://localhost:3001 stress-test/k6_load_test.js
   ```
3. **Jalankan Web App HMS Penuh (port `3000`, Node.js v22+/v26):**
   ```powershell
   cd hms-bhumi-waras
   node src/server.js
   ```
