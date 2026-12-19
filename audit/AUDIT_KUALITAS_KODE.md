# LAPORAN AUDIT KUALITAS KODE & MODULARITAS PARNAS
## SIMRS & *E-Prescription* PoC (`backend-poc/`)

- **Tanggal Audit:** 2026-12-10T14:27:31.146Z
- **Total File Sumber:** 11 file JavaScript (`node --check` lulus 100%)
- **Total Baris Kode Efektif (LOC):** 610 baris
- **Rata-rata Kompleksitas Siklomatik (Proxy):** 4.91 *(rendah/sederhana, batas sehat <= 10)*

## 1. Metrik per Berkas
| Berkas | Syntax | LOC | Baris Komentar | Kompleksitas | Ketergantungan (`require`) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `backend-poc/src/events/DomainEventBus.js` | PASS | 33 | 15 | 3 | *(Mandiri)* |
| `backend-poc/src/facade/EPrescriptionFacade.js` | PASS | 61 | 10 | 5 | *(Mandiri)* |
| `backend-poc/src/interfaces/contracts.js` | PASS | 49 | 30 | 1 | *(Mandiri)* |
| `backend-poc/src/middleware/authMiddleware.js` | PASS | 57 | 6 | 7 | `crypto` |
| `backend-poc/src/repositories/BillingRepository.js` | PASS | 18 | 4 | 2 | *(Mandiri)* |
| `backend-poc/src/repositories/InventoryRepository.js` | PASS | 71 | 17 | 5 | `../interfaces/contracts` |
| `backend-poc/src/repositories/PrescriptionRepository.js` | PASS | 31 | 3 | 3 | `../interfaces/contracts` |
| `backend-poc/src/server.js` | PASS | 121 | 3 | 17 | `http`, `fs`, `path`, `./events/DomainEventBus`, `./repositories/InventoryRepository`, `./repositories/PrescriptionRepository`, `./repositories/BillingRepository`, `./services/InventoryService`, `./services/PrescriptionService`, `./services/BillingService`, `./facade/EPrescriptionFacade`, `./middleware/authMiddleware` |
| `backend-poc/src/services/BillingService.js` | PASS | 34 | 10 | 1 | `crypto`, `../interfaces/contracts` |
| `backend-poc/src/services/InventoryService.js` | PASS | 98 | 19 | 7 | `crypto` |
| `backend-poc/src/services/PrescriptionService.js` | PASS | 37 | 6 | 3 | `crypto` |

## 2. Verifikasi Pilar David Parnas
- [x] **LULUS** — Information Hiding: InventoryRepository menggunakan field privat #internalStockTable
- [x] **LULUS** — Low Coupling: BillingService tidak mengimpor InventoryRepository atau InventoryService
- [x] **LULUS** — Observer Decoupling: DomainEventBus memiliki 0 ketergantungan ke modul domain
