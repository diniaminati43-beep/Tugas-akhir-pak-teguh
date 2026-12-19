const crypto = require('crypto');

/**
 * InventoryService — High Cohesion untuk validasi stok & Atomic Dispensing.
 * Menggunakan per-resource Async Mutex Lock guna mencegah race condition / over-dispensing.
 */
class InventoryService {
  /**
   * @param {import('../repositories/InventoryRepository')} inventoryRepo
   * @param {import('../events/DomainEventBus')} eventBus
   */
  constructor(inventoryRepo, eventBus) {
    this.inventoryRepo = inventoryRepo;
    this.eventBus = eventBus;
    this.activeLocks = new Map();
    this.dispenseIdempotency = new Set();
  }

  listMedicines() {
    return this.inventoryRepo.listAll();
  }

  getMedicine(code) {
    return this.inventoryRepo.findByCode(code);
  }

  /**
   * Menjalankan critical section secara terurut per kunci (simulasi Distributed Lock / Redis Lock).
   * @param {string} lockKey
   * @param {Function} task
   */
  async #withAtomicLock(lockKey, task) {
    const previous = this.activeLocks.get(lockKey) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    this.activeLocks.set(lockKey, previous.then(() => current));

    await previous;
    try {
      return await task();
    } finally {
      release();
      if (this.activeLocks.get(lockKey) === current) {
        this.activeLocks.delete(lockKey);
      }
    }
  }

  /**
   * Memotong stok obat secara atomik & menerbitkan BillingDTO via Observer (DomainEventBus).
   * Pembacaan status resep dan pembaruan status dilakukan di dalam kunci yang sama agar linearizable.
   */
  async deductStockAtomic({ prescriptionId, getPrescription, onDispenseSuccess, idempotencyKey }) {
    if (idempotencyKey && this.dispenseIdempotency.has(idempotencyKey)) {
      return { status: 409, error: 'DUPLICATE_REQUEST', message: 'Permintaan dispense duplikat terdeteksi (idempotency guard).' };
    }

    const lockKey = `rx:${prescriptionId}`;
    return this.#withAtomicLock(lockKey, async () => {
      const prescription = getPrescription(prescriptionId);
      if (!prescription) {
        return { status: 404, error: 'NOT_FOUND', message: `Resep ${prescriptionId} tidak ditemukan.` };
      }
      if (prescription.status === 'DISPENSED') {
        return { status: 409, error: 'ALREADY_DISPENSED', message: `Resep ${prescription.id} sudah ditebus sebelumnya.` };
      }

      // Kunci stok obat agar request paralel pada SKU sama tidak memotong ganda
      const medLockKey = prescription.items.map((i) => i.medicineCode).sort().join('|');
      return this.#withAtomicLock(`stock:${medLockKey}`, async () => {
        const result = this.inventoryRepo.atomicDeduct(prescription.items);
        if (!result.ok) {
          return { status: 409, error: result.reason, message: result.message };
        }

        if (idempotencyKey) {
          this.dispenseIdempotency.add(idempotencyKey);
        }

        const updatedPrescription = onDispenseSuccess(prescription.id);
        const totalAmount = result.billedItems.reduce((acc, it) => acc + it.qty * it.unitPrice, 0);
        const billingDto = {
          eventId: `evt-${crypto.randomUUID().slice(0, 8)}`,
          prescriptionId: updatedPrescription.id,
          patientId: updatedPrescription.patientId,
          dispensedAt: updatedPrescription.dispensedAt,
          items: result.billedItems.map(({ medicineCode, medicineName, qty, unitPrice }) => ({
            medicineCode,
            medicineName,
            qty,
            unitPrice
          })),
          totalAmount
        };

        // Observer Pattern: publikasikan event ke BillingService tanpa coupling langsung
        this.eventBus.publish('PrescriptionDispensedEvent', billingDto);

        return {
          status: 200,
          prescription: updatedPrescription,
          billedItems: result.billedItems,
          totalAmount,
          eventId: billingDto.eventId
        };
      });
    });
  }
}

module.exports = InventoryService;
