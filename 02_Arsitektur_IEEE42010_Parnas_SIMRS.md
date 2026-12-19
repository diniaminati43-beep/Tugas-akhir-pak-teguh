# CETAK BIRU ARSITEKTUR PERANGKAT LUNAK (IEEE 42010) & MODULARITAS PARNAS
## SIMRS Multi-Platform & Modul *E-Prescription* Obat — Rumah Sakit Bhumi Waras

| Atribut | Keterangan |
| :--- | :--- |
| **Mata Kuliah** | Analisis dan Desain Perangkat Lunak (ADPL) — `24TIF301` |
| **Dosen Pengampu** | Teguh Tamrin, S.Kom., M.Kom. |
| **Anggota Kelompok** | 1. Dini Aminati Dewi (`251240001613`)<br/>2. Vina Ariyanti (`251240001650`)<br/>3. Muhammad Dani Prasetya (`251240001595`)<br/>4. Muhammad Hanif Abdillah (`251240001578`) |
| **Studi Kasus** | Opsi B: **Rumah Sakit Bhumi Waras** (SIMRS & *E-Prescription*) |
| **Standar Acuan** | **ISO/IEC/IEEE 42010** (*Architecture Description*) & **Prinsip Modularitas David Parnas** |
| **Artefak Terkait** | [fig2_component_ieee42010.png](assets/diagrams/fig2_component_ieee42010.png) • [fig3_deployment.png](assets/diagrams/fig3_deployment.png) • [AUDIT_KUALITAS_KODE.md](audit/AUDIT_KUALITAS_KODE.md) • [Figma](https://www.figma.com/design/eQByh4Hi0Afj40WgjOSpL6) |
| **Tahapan PjBL** | Minggu 2 (Pertemuan 12) — Cetak Biru Arsitektur & Kontrak Antarmuka |

---

## 1. Deskripsi Arsitektur Berstandar IEEE 42010

Sesuai standar **IEEE 42010**, deskripsi arsitektur disusun berdasarkan pemangku kepentingan (*Stakeholders*), kekhawatiran teknis (*Concerns*), serta sudut pandang (*Viewpoints/Views*) untuk menjawab ketiga masalah utama di **RS Bhumi Waras**.

### 1.1 Pemetaan *Stakeholders* & *Concerns*
| *Stakeholder* | *Concern* (Kepentingan Utama) | Kode Masalah / NFR Terkait |
| :--- | :--- | :--- |
| **Dokter & Apoteker** | Aplikasi Web/Mobile tetap cepat dan tidak *crash* saat jam sibuk (5.000 *users* di apotek & pendaftaran). | `PROB-01`, `NFR-01`, `NFR-02` (`<= 1.5s`, `300+ RPS`) |
| **Kepala Instalasi Farmasi** | Stok obat akurat, tidak pernah terpotong ganda (*over-dispensing*) saat banyak apoteker memproses resep bersamaan. | `PROB-02`, `NFR-04` (`0 over-dispensing`) |
| **Tim Keuangan / Billing** | Modul penagihan tetap stabil meski struktur tabel basis data stok obat di farmasi diubah/diperbarui. | `PROB-03`, `NFR-05` (*Low Coupling*) |
| **Manajemen RS Bhumi Waras** | Keamanan akses berbasis peran dan tampilan UI konsisten dengan *Brand Guide* dominan putih (`#FFFFFF`, `#004080`, `#43A88B`, `#ADE88B`). | `NFR-03` (`OAuth2/JWT`), `NFR-06` |

---

## 2. *Component View* (Diagram Komponen & Antarmuka)

Arsitektur memisahkan sistem menjadi komponen-komponen modular yang berkomunikasi melalui kontrak antarmuka eksplisit (*Provided* & *Required Interfaces*) serta menerapkan *Design Patterns* (**Facade**, **Repository**, **Observer**).

```mermaid
flowchart TB
    subgraph Clients["Lapisan Klien (RS Bhumi Waras UI - Dominan Putih)"]
        WEB["Web App Dokter & Apotek"]
        MOB["Mobile App Dokter & Pasien"]
    end

    subgraph Edge["API Gateway & Security"]
        GW["API Gateway / Load Balancer"]
        AUTH["Auth Middleware (OAuth2 / JWT + RBAC)"]
    end

    subgraph FacadeLayer["Facade Layer"]
        FAC["EPrescriptionFacade<br/>«Provided: IEPrescriptionAPI»"]
    end

    subgraph CoreServices["Domain Services (High Cohesion)"]
        RX["PrescriptionService<br/>«Provided: IPrescriptionService»"]
        INV["InventoryService<br/>«Provided: IInventoryService»<br/>(Atomic Lock / Anti Over-Dispensing)"]
        BUS["DomainEventBus<br/>«Observer Pattern»"]
        BIL["BillingService<br/>«Provided: IBillingObserver»"]
    end

    subgraph DataLayer["Repository & Persistence (Information Hiding)"]
        RXREPO["PrescriptionRepository<br/>«Provided: IPrescriptionRepo»"]
        INVREPO["InventoryRepository<br/>«Provided: IInventoryRepo»"]
        BILREPO["BillingRepository<br/>«Provided: IBillingRepo»"]
        DB_RX[("DB Resep")]
        DB_INV[("DB Stok Obat<br/>(Tersembunyi)")]
        DB_BIL[("DB Billing")]
        REDIS[("Redis Lock & Cache")]
    end

    WEB --> GW
    MOB --> GW
    GW --> AUTH --> FAC

    FAC -->|"Required: IPrescriptionService"| RX
    FAC -->|"Required: IInventoryService"| INV

    RX -->|"Required: IPrescriptionRepo"| RXREPO --> DB_RX
    INV -->|"Required: IInventoryRepo"| INVREPO --> DB_INV
    INV -->|"Distributed Atomic Lock"| REDIS

    INV -.->|"Publish: PrescriptionDispensedEvent"| BUS
    BUS -.->|"Notify: onPrescriptionDispensed(DTO)"| BIL
    BIL -->|"Required: IBillingRepo"| BILREPO --> DB_BIL
```

---

## 3. Definisi *Provided Interfaces* & *Required Interfaces*

Tabel berikut mendefinisikan kontrak resmi antarkomponen sesuai tuntutan Minggu 2:

| Komponen | *Provided Interfaces* (Layanan yang Disediakan) | *Required Interfaces* (Ketergantungan yang Dibutuhkan) | Pola Desain (*Design Pattern*) |
| :--- | :--- | :--- | :--- |
| **`EPrescriptionFacade`** | `IEPrescriptionAPI` (`createPrescription()`, `dispensePrescription()`) | `IAuthGuard`, `IPrescriptionService`, `IInventoryService` | **Facade** — menyederhanakan orkestrasi dari klien Web/Mobile menjadi 1 titik masuk terstruktur. |
| **`PrescriptionService`** | `IPrescriptionService` (`create()`, `getById()`, `markDispensed()`) | `IPrescriptionRepo` | *Service Layer* — memvalidasi aturan bisnis resep dan *idempotency*. |
| **`InventoryService`** | `IInventoryService` (`checkStock()`, `deductStockAtomic()`) | `IInventoryRepo`, `IEventPublisher` | *Atomic Concurrency Control* — menjamin pengurangan stok aman dari *race condition*. |
| **`InventoryRepository`** | `IInventoryRepo` (`findStockByCode()`, `atomicDeduct(sku, qty)`) | Koneksi Driver DB Stok Obat (internal/tersembunyi) | **Repository** — membungkus seluruh query SQL/ORM stok agar struktur tabel tersembunyi. |
| **`DomainEventBus`** | `IEventPublisher` (`publish(event)`), `IEventSubscriber` (`subscribe()`) | Daftar *subscriber* (`IBillingObserver`) | **Observer** — memutus ketergantungan langsung antara Farmasi dan Billing. |
| **`BillingService`** | `IBillingObserver` (`onPrescriptionDispensed(BillingDTO)`) | `IBillingRepo` | **Observer (Listener)** — membuat tagihan hanya dari kontrak `BillingDTO`, bukan membaca tabel stok. |

### Kontrak DTO Anti *Tight Coupling* (`BillingDTO`)
Agar perubahan skema DB stok obat **tidak pernah memengaruhi Billing**, data yang dikirim lewat `DomainEventBus` dibatasi hanya pada DTO standar:
```json
{
  "eventId": "evt-98231",
  "prescriptionId": "RX-20261206-001",
  "patientId": "PAT-1045",
  "dispensedAt": "2026-12-06T19:05:00+07:00",
  "items": [
    { "medicineCode": "OBT-AMX-500", "medicineName": "Amoxicillin 500mg", "qty": 10, "unitPrice": 2500 }
  ],
  "totalAmount": 25000
}
```
> Jika tim Farmasi mengubah nama kolom `qty_available` menjadi `stock_on_hand` atau memecah tabel `obat_stok` menjadi `obat_batch_gudang`, perubahan tersebut berhenti di dalam `InventoryRepository`. Kontrak `IInventoryRepo` dan `BillingDTO` tetap sama, sehingga `BillingService` **0% terdampak**.

---

## 4. Penerapan 3 Pilar Modularitas David Parnas

| Pilar David Parnas | Konsep Teori | Implementasi Konkret pada SIMRS RS Bhumi Waras | Masalah yang Diselesaikan |
| :--- | :--- | :--- | :--- |
| **1. *Information Hiding*** | Setiap modul menyembunyikan keputusan desain yang paling mungkin berubah (khususnya struktur data/tabel DB) di balik antarmuka stabil. | Skema tabel DB stok obat disembunyikan di dalam `InventoryRepository`. Modul `BillingService` maupun `EPrescriptionFacade` **dilarang** melakukan `JOIN` atau query langsung ke tabel stok. | **`PROB-03`**: Perubahan struktur DB stok obat tidak lagi menyebabkan error pada modul *billing*. |
| **2. *High Cohesion*** | Elemen di dalam satu modul memiliki tanggung jawab tunggal yang erat kaitannya. | `PrescriptionService` hanya mengurus alur resep; `InventoryService` hanya mengurus validasi & pemotongan stok atomik; `BillingService` hanya mengurus faktur tagihan. | Mencegah *God Class / Monolith Spageti* dan memudahkan audit kualitas kode. |
| **3. *Low Coupling*** | Ketergantungan antarmodul dibuat seminimal mungkin melalui antarmuka abstrak dan event asinkron/terisolasi. | `InventoryService` tidak mengimpor atau memanggil `BillingService` secara langsung; ia hanya menerbitkan event `PrescriptionDispensedEvent` ke `DomainEventBus` (*Observer*). | Layanan Farmasi tetap cepat (`<= 1.5s`) dan tidak ikut *crash* jika modul Billing sedang sibuk/maintenance. |

---

## 5. *Concurrency View* (Solusi Anti *Over-Dispensing* — `PROB-02`)

```mermaid
sequenceDiagram
    autonumber
    actor A1 as Apoteker A
    actor A2 as Apoteker B (Bersamaan)
    participant FAC as EPrescriptionFacade
    participant INV as InventoryService
    participant LOCK as Atomic Lock / Mutex
    participant REPO as InventoryRepository
    participant BUS as DomainEventBus
    participant BIL as BillingService

    par Permintaan Konkuren (Stok sisa = 10, butuh 10)
        A1->>FAC: POST /dispense (RX-001, key: K1)
        A2->>FAC: POST /dispense (RX-001 / item sama, key: K2)
    end

    FAC->>INV: deductStockAtomic(RX-001)
    INV->>LOCK: Acquire Lock (medicineCode / prescriptionId)
    Note over LOCK: Hanya 1 thread/request masuk bagian kritis

    INV->>REPO: Cek status & stok >= qty (Stok=10 >= 10)
    REPO-->>INV: Valid -> Kurangi stok menjadi 0 & status DISPENSED
    INV->>LOCK: Release Lock
    INV-->>FAC: 200 OK (DISPENSED, sisa stok = 0)
    FAC-->>A1: 200 OK ("Resep berhasil diproses")

    Note over INV,A2: Giliran Request Apoteker B masuk setelah Lock dilepas
    INV->>LOCK: Acquire Lock
    INV->>REPO: Cek status & stok (Sudah DISPENSED / Stok=0 < 10)
    REPO-->>INV: Gagal (Stok kurang / sudah diproses)
    INV->>LOCK: Release Lock
    INV-->>FAC: 409 Conflict
    FAC-->>A2: 409 Conflict ("Resep sudah diproses / stok tidak cukup")

    INV--)BUS: Publish PrescriptionDispensedEvent (BillingDTO)
    BUS--)BIL: onPrescriptionDispensed(BillingDTO)
    BIL->>BIL: Buat Invoice di DB Billing secara terpisah
```

---

## 6. *Deployment View* (Solusi Beban Puncak 5.000 *Users* — `PROB-01`)

Untuk menangani beban puncak **5.000 *users*** di apotek & pendaftaran dengan target **`300+ RPS`** dan **`latency <= 1.5 detik`**, arsitektur *deployment* menggunakan penskalaan horizontal *stateless*:

```mermaid
flowchart LR
    subgraph ClientNodes["<<device>> Client Devices"]
        W["Web Browser<br/>(Dokter / Apoteker / Kasir)"]
        M["Android / iOS App<br/>(Dokter Mobile)"]
    end

    subgraph EdgeNode["<<server>> Reverse Proxy / Edge"]
        LB["Load Balancer / API Gateway<br/>(Rate Limit + TLS + JWT Verify)"]
    end

    subgraph AppCluster["<<executionEnvironment>> Stateless App Cluster (Auto-Scale)"]
        APP1["SIMRS API Node 1<br/>(Facade + Services)"]
        APP2["SIMRS API Node 2<br/>(Facade + Services)"]
        APP3["SIMRS API Node N<br/>(Facade + Services)"]
    end

    subgraph DataNodes["<<database / cache>> Persistence Tier"]
        RD[("Redis Cluster<br/>Atomic Lock & Stock Cache")]
        DB1[("Primary DB<br/>(Transactional Write)")]
        DB2[("Read Replica DB<br/>(Query Daftar Obat/Resep)")]
    end

    W -->|"HTTPS / REST JSON"| LB
    M -->|"HTTPS / REST JSON"| LB
    LB --> APP1
    LB --> APP2
    LB --> APP3

    APP1 --> RD
    APP2 --> RD
    APP3 --> RD

    APP1 --> DB1
    APP2 --> DB1
    APP3 --> DB1

    APP1 -.->|"Read-Only"| DB2
    APP2 -.->|"Read-Only"| DB2
```

**Mengapa *Deployment* Ini Mengatasi `PROB-01` (*Crash* 5.000 *Users*)?**
1. ***Stateless* JWT Auth:** Server aplikasi tidak menyimpan sesi di memori lokal, sehingga *Load Balancer* bebas membagi beban ke banyak node (`Node 1..N`).
2. **Pemisahan *Read* vs *Write* + Cache Redis:** Permintaan lihat daftar obat/antrean dialihkan ke Cache Redis / *Read Replica*, sehingga *Primary DB* tidak terkunci oleh query baca saat jam sibuk.
3. ***Connection Pooling*:** Membatasi koneksi database agar DB tidak kehabisan memori (*exhausted*) saat ribuan request masuk bersamaan.

---

## 7. Panduan Cepat Menggambar Diagram di StarUML (Minggu 2)

Agar siap dimasukkan ke **Laporan Paper IEEE** dan **Video YouTube**, ikuti langkah berikut di aplikasi **StarUML** (`https://staruml.io`):

### A. Membuat *Component Diagram*
1. Buka StarUML → pilih menu **Model → Add Diagram → Component Diagram**.
2. Dari *Toolbox* kiri, tarik **Component** untuk:
   - `WebPortalRS`, `MobileAppRS`
   - `APIGateway`
   - `EPrescriptionFacade`
   - `PrescriptionService`, `InventoryService`, `DomainEventBus`, `BillingService`
   - `PrescriptionRepository`, `InventoryRepository`, `BillingRepository`
3. Tambahkan **Port** dan **Interface** (*Provided Interface* simbol bulat `—o`, *Required Interface* simbol setengah lingkaran `—(`):
   - Klik komponen target → pilih *Add → Provided Interface* (`IInventoryRepo`, `IPrescriptionService`, `IBillingObserver`, dll.).
   - Tarik **Interface Realization** dari `InventoryRepository` ke `IInventoryRepo`.
   - Tarik **Dependency** / **Required Interface** dari `InventoryService` ke `IInventoryRepo`.
4. Beri label *stereotype* pola desain pada komponen: `«Facade»`, `«Repository»`, `«Observer»`.
5. Ekspor gambar: **File → Export Diagram As → PNG** (resolusi tinggi, latar putih sesuai tema RS Bhumi Waras).

### B. Membuat *Deployment Diagram*
1. Pilih menu **Model → Add Diagram → Deployment Diagram**.
2. Tarik **Node** (*Device* / *Execution Environment*) untuk:
   - `Client Workstation / Mobile`
   - `Load Balancer / API Gateway`
   - `Stateless SIMRS API Cluster (Node 1..N)`
   - `Redis Cache & Lock Server`
   - `Database Server (Primary & Read Replica)`
3. Hubungkan antar Node dengan **Communication Path** dan beri label protokol (`HTTPS`, `REST/JSON`, `TCP/SQL`, `Redis Protocol`).
4. Ekspor ke PNG untuk dilampirkan pada Laporan & Slide Presentasi.
