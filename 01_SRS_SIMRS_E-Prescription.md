# DOKUMEN SPESIFIKASI KEBUTUHAN PERANGKAT LUNAK (SRS)
## Redesain Arsitektur SIMRS Multi-Platform & Modul *E-Prescription* Obat — RS Bhumi Waras

| Atribut | Keterangan |
| :--- | :--- |
| **Mata Kuliah** | Analisis dan Desain Perangkat Lunak (ADPL) — `24TIF301` (3 SKS) |
| **Dosen Pengampu** | Teguh Tamrin, S.Kom., M.Kom. |
| **Institusi** | Program Studi Teknik Informatika — UNISNU Jepara |
| **Studi Kasus** | Opsi B: Perusahaan / Industri (**Rumah Sakit Bhumi Waras** — SIMRS & Modul *E-Prescription*) |
| **Skema Pengerjaan** | Skema 2: Minimal Backend + *Proof of Concept* (PoC) + *Stress Test* (k6) |
| **Anggota Kelompok** | 1. Dini Aminati Dewi (`251240001613`)<br/>2. Vina Ariyanti (`251240001650`)<br/>3. Muhammad Dani Prasetya (`251240001595`)<br/>4. Muhammad Hanif Abdillah (`251240001578`) |
| **Tahapan PjBL** | Minggu 1 (Pertemuan 11) — Analisis Kebutuhan & Dokumen SRS |

---

## 1. Pendahuluan

### 1.1 Tujuan Dokumen
Dokumen *Software Requirements Specification* (SRS) ini disusun untuk mendefinisikan secara sistematis permasalahan teknis, kebutuhan fungsional, dan kebutuhan non-fungsional pada **SIMRS Multi-Platform (Web & Mobile) dan Modul *E-Prescription* Obat**. Dokumen ini menjadi acuan utama bagi tahap perancangan arsitektur berstandar **IEEE 42010** dan modularitas **David Parnas** (Minggu 2), pembuatan prototipe Figma & PoC API + *stress testing* (Minggu 3), serta penyusunan laporan akhir paper IEEE (Minggu 4).

### 1.2 Ruang Lingkup Sistem
Sistem yang dirancang berfokus pada alur layanan kritis Rumah Sakit dari pendaftaran/pemeriksaan pasien hingga penebusan resep obat dan penagihan (*billing*):
1. **Portal Dokter (Web & Mobile):** Pembuatan resep elektronik (*E-Prescription*) pasien rawat jalan maupun rawat inap.
2. **Modul Farmasi / Apotek:** Antrean resep masuk, validasi ketersediaan stok obat, dan pemotongan stok secara atomik (*dispensing*).
3. **Modul Billing / Kasir:** Penerimaan rincian biaya obat secara terpisah (*decoupled*) tanpa bergantung langsung pada struktur tabel basis data stok obat.

### 1.3 Definisi, Akronim, dan Singkatan
- **SIMRS:** Sistem Informasi Manajemen Rumah Sakit.
- ***E-Prescription*:** Sistem peresepan obat secara elektronik oleh dokter yang langsung terhubung ke unit farmasi.
- ***Over-Dispensing*:** Kondisi stok obat terpotong lebih dari seharusnya akibat transaksi bersamaan (*race condition*).
- **FR / NFR:** *Functional Requirement* / *Non-Functional Requirement*.
- **RPS:** *Requests Per Second*.
- **OAuth2 / JWT:** Standar otorisasi dan token autentikasi aman (*JSON Web Token*).

---

## 2. Analisis Permasalahan Arsitektur (Studi Kasus Opsi B)

Berdasarkan observasi skenario permasalahan teknis pada sistem SIMRS eksisting, terdapat tiga masalah arsitektural utama yang harus diselesaikan:

| Kode Masalah | Permasalahan Teknis Eksisting | Dampak Operasional | Akar Masalah Arsitektural |
| :--- | :--- | :--- | :--- |
| **PROB-01** | **Crash sistem saat beban puncak 5.000 *users*** di loket apotek & pendaftaran. | Layanan pasien terhenti, antrean menumpuk, dan potensi kegagalan transaksi resep. | Arsitektur monolitik tanpa *load handling*, *connection pooling*, maupun *caching/queueing*. |
| **PROB-02** | **Terjadi *over-dispensing*** (stok obat terpotong ganda saat diakses bersamaan). | Selisih stok fisik vs sistem, obat habis tidak tercatat, dan potensi salah serah/batal resep. | Tidak ada mekanisme *concurrency control* (*atomic update / locking / idempotency*) saat akses konkuren. |
| **PROB-03** | **Perubahan struktur DB stok obat menyebabkan error pada modul *billing***. | *Downtime* pada modul kasir/tagihan setiap kali tim farmasi memperbarui skema tabel stok. | *Tight coupling* — modul *billing* mengakses langsung tabel internal DB stok obat tanpa *service interface*. |

---

## 3. Gambaran Umum Sistem & *Use Case*

### 3.1 Karakteristik Aktor
| Aktor | Hak Akses (Role RBAC) | Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **Dokter** | `ROLE_DOCTOR` | Login (OAuth2/JWT), memeriksa riwayat pasien, membuat dan mengirim *E-Prescription*. |
| **Apoteker** | `ROLE_PHARMACIST` | Menerima antrean *E-Prescription*, memverifikasi dan mengeksekusi pemotongan stok obat (*dispense*) secara atomik. |
| **Petugas Billing / Kasir** | `ROLE_BILLING` | Menerima ringkasan item & harga resep yang sudah tervalidasi untuk pembuatan tagihan pasien. |
| **Admin Sistem** | `ROLE_ADMIN` | Mengelola master data obat, konfigurasi batas stok, dan memantau log audit sistem. |

### 3.2 Diagram *Use Case* (Untuk Diadaptasi ke Draw.io / StarUML)

```mermaid
flowchart LR
    Doc(["Dokter"])
    Phar(["Apoteker"])
    Bill(["Petugas Billing"])
    Adm(["Admin Sistem"])

    subgraph SIMRS["Sistem SIMRS & E-Prescription"]
        UC0(["Autentikasi OAuth2 / JWT"])
        UC1(["UC-01: Buat & Kirim E-Prescription"])
        UC2(["UC-02: Cek Ketersediaan Stok Obat"])
        UC3(["UC-03: Proses Dispensing & Potong Stok Atomik"])
        UC4(["UC-04: Sinkronisasi Tagihan ke Billing"])
        UC5(["UC-05: Kelola Master Data & Stok Obat"])
    end

    Doc --> UC1
    Phar --> UC2
    Phar --> UC3
    Bill --> UC4
    Adm --> UC5

    UC1 -.->|"&lt;&lt;include&gt;&gt;"| UC0
    UC3 -.->|"&lt;&lt;include&gt;&gt;"| UC0
    UC3 -.->|"&lt;&lt;include&gt;&gt;"| UC2
    UC3 -.->|"&lt;&lt;trigger/event&gt;&gt;"| UC4
    UC4 -.->|"&lt;&lt;include&gt;&gt;"| UC0
    UC5 -.->|"&lt;&lt;include&gt;&gt;"| UC0
```

> **Catatan & Artefak Terkait:** Diagram *Use Case* resmi telah dirender ke [fig1_use_case.png](assets/diagrams/fig1_use_case.png). Seluruh kebutuhan (`FR-01`–`FR-03`, `NFR-01`–`NFR-06`) telah dipetakan ke prototipe Figma (`https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6`), PoC API (`backend-poc/`), serta diuji empiris dengan Grafana k6 (`449.69 RPS`, `p(95) = 1.94 ms`, `0 over-dispensing`).

---

## 4. Spesifikasi Kebutuhan Perangkat Lunak

### 4.1 Kebutuhan Fungsional (*Functional Requirements*)

#### `FR-01`: Pembuatan & Pengiriman *E-Prescription* (Multi-Platform)
- **Deskripsi:** Dokter harus dapat membuat resep elektronik melalui aplikasi Web atau Mobile untuk pasien terdaftar dan mengirimkannya ke antrean farmasi.
- **Input:** `patient_id`, `doctor_id`, daftar `items` (`medicine_code`, `quantity`, `dosage_instruction`), dan `idempotency_key`.
- **Proses:**
  1. Sistem memverifikasi token JWT dan peran `ROLE_DOCTOR`.
  2. Sistem memvalidasi kelengkapan item resep dan mengecek apakah `idempotency_key` sudah pernah diproses.
  3. Sistem menyimpan resep dengan status `PENDING_DISPENSE` dan meneruskan notifikasi/event ke antrean apotek.
- **Output:** ID Resep (`prescription_id`), status `PENDING_DISPENSE`, dan timestamp pembuatan.

#### `FR-02`: Validasi & Pemotongan Stok Obat Secara Atomik (*Anti Over-Dispensing*)
- **Deskripsi:** Apoteker dapat memproses penebusan resep (*dispense*), dan sistem wajib menjamin stok obat hanya terpotong tepat satu kali sesuai jumlah resep meskipun terjadi permintaan bersamaan pada waktu yang sama.
- **Input:** `prescription_id`, `pharmacist_id`, dan `idempotency_key`.
- **Proses:**
  1. Sistem memverifikasi token JWT dan peran `ROLE_PHARMACIST`.
  2. Sistem menerapkan mekanisme penguncian atomik (*atomic lock / optimistic concurrency control* atau *mutex/transaction*) pada baris stok obat terkait.
  3. Sistem memastikan `stok_saat_ini >= quantity` dan status resep masih `PENDING_DISPENSE`.
  4. Jika valid, stok dikurangi secara atomik dan status resep berubah menjadi `DISPENSED`; jika stok kurang atau resep sudah diproses, sistem menolak permintaan kedua dengan status `409 Conflict`.
- **Output:** Status `DISPENSED`, sisa stok terbaru, atau pesan error terkendali tanpa pengurangan stok ganda.

#### `FR-03`: Integrasi Tagihan Obat ke Modul *Billing* Secara Terpisah (*Decoupled*)
- **Deskripsi:** Setelah resep berstatus `DISPENSED`, modul *billing* menerima rincian tagihan obat melalui antarmuka layanan (*Provided Interface* / *Event Observer*) tanpa mengakses langsung tabel database stok obat.
- **Input:** Event/DTO `PrescriptionDispensedEvent` (`prescription_id`, `patient_id`, `billed_items[{sku, qty, unit_price}]`, `total_amount`).
- **Proses:**
  1. Modul Farmasi menerbitkan event atau memanggil kontrak *interface* `IBillingNotifier` setelah transaksi *dispensing* sukses.
  2. Modul *Billing* menerima DTO (*Data Transfer Object*) berformat standar yang terisolasi dari skema tabel internal gudang/stok obat.
  3. Modul *Billing* membuat atau memperbarui tagihan pasien (`INVOICE_CREATED`).
- **Output:** `invoice_id` dan rincian total biaya obat pasien yang tersimpan independen di domain *billing*.

---

### 4.2 Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

| ID NFR | Kategori | Spesifikasi Target Terukur | Metode Verifikasi |
| :--- | :--- | :--- | :--- |
| **NFR-01** | *Performance & Scalability* | Sistem mampu melayani throughput minimal **300+ RPS** dan bertahan pada simulasi lonjakan beban hingga **5.000 *users*** di unit apotek & pendaftaran tanpa *crash* (`error rate < 1%` pada request valid). | Uji beban (*Stress Test*) menggunakan **k6** / **JMeter**. |
| **NFR-02** | *Latency / Response Time* | Waktu respons (*latency*) p95 untuk endpoint kritis (`POST /prescriptions` dan `POST /prescriptions/:id/dispense`) harus **<= 1.5 detik** (1.500 ms). | Laporan metrik `http_req_duration` p(95) pada **k6** / **JMeter**. |
| **NFR-03** | *Security* | Seluruh endpoint API wajib dilindungi autentikasi dan otorisasi berbasis **OAuth2 / JWT** dengan pemisahan hak akses (*RBAC*: Dokter, Apoteker, Billing, Admin). | Pengujian akses tanpa token (`401`) dan lintas peran (`403`). |
| **NFR-04** | *Data Consistency & Concurrency* | **0 kasus *over-dispensing*** pada pengujian konkuren (misal 50–100 request paralel menebus stok terbatas atau resep yang sama). | *Concurrency test* pada **k6** dan pengecekan *invariant* `stok_awal - stok_akhir == total_qty_terjual`. |
| **NFR-05** | *Modularity & Maintainability* | Menerapkan 3 pilar **David Parnas** (*Information Hiding*, *High Cohesion*, *Low Coupling*) dan pola **Repository / Facade / Observer** sehingga perubahan skema DB stok obat **tidak menyebabkan error** pada modul *billing*. | Review desain **IEEE 42010** (StarUML) & audit struktur kode (*Skeleton/PoC*). |
| **NFR-06** | *Usability & Visual Brand Consistency* | Antarmuka Web & Mobile wajib mengikuti *Brand Guidelines* **RS Bhumi Waras** dengan dominan putih (`#FFFFFF` 60%), *Deep Navy* (`#004080` 20%), *Teal* (`#43A88B` 12%), *Lime Green* (`#ADE88B` 8%), tipografi Montserrat/Inter, serta kontras teks yang memenuhi aksesibilitas. | Inspeksi prototipe **Figma** & pemeriksaan kontras UI (*light/white-dominant theme*). |

---

## 5. *Requirements Traceability Matrix* (RTM)

Matriks ketertelusuran berikut memastikan setiap permasalahan studi kasus terpetakan hingga ke rancangan arsitektur dan metode pengujiannya:

| ID Masalah | Deskripsi Masalah | ID Kebutuhan (FR / NFR) | ID *Use Case* | Solusi Arsitektur (Target Minggu 2) | Bukti Pengujian (Target Minggu 3) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PROB-01** | *Crash* saat beban puncak 5.000 *users* | `FR-01`, `NFR-01`, `NFR-02` | `UC-01`, `UC-02` | API Gateway / Load Balancer, *Stateless Auth* (JWT), pemisahan layanan (*Service Layer*), & *connection pooling* / *in-memory cache*. | *Stress test* **k6**: throughput >= 300 RPS & `p(95) <= 1.5s`. |
| **PROB-02** | *Over-dispensing* (stok terpotong ganda) | `FR-02`, `NFR-04` | `UC-03` | *Atomic Dispensing* di *Inventory/Pharmacy Service* via *Repository Pattern* + *Lock/Idempotency Key*. | Uji konkuren paralel di **k6**: stok tidak pernah minus/terpotong ganda. |
| **PROB-03** | Perubahan DB stok merusak modul *billing* | `FR-03`, `NFR-05` | `UC-04` | *Information Hiding* (David Parnas): DB stok tersembunyi di balik `IInventoryRepository`; komunikasi ke *Billing* via **Observer / Event Bus** & **Facade**. | Simulasi perubahan internal struktur tabel/model stok tanpa mengubah kode modul *Billing*. |
| *(Standar Keamanan)* | Kontrol akses multi-peran Web & Mobile | `NFR-03` | `UC-00` | *Auth Middleware* berbasis OAuth2 / JWT + *RBAC Guard*. | Pengujian token valid/invalid/beda peran pada endpoint PoC. |
