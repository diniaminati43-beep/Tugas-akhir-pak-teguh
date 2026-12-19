/**
 * EPrescriptionFacade — Implementasi Facade Pattern (Provided Interface: IEPrescriptionAPI).
 * Menyediakan satu titik masuk terpadu bagi klien Web & Mobile RS Bhumi Waras,
 * menyembunyikan kompleksitas orkestrasi PrescriptionService, InventoryService, dan EventBus.
 */
class EPrescriptionFacade {
  /**
   * @param {import('../services/PrescriptionService')} prescriptionService
   * @param {import('../services/InventoryService')} inventoryService
   * @param {import('../services/BillingService')} billingService
   */
  constructor(prescriptionService, inventoryService, billingService) {
    this.prescriptionService = prescriptionService;
    this.inventoryService = inventoryService;
    this.billingService = billingService;
  }

  listMedicines() {
    return this.inventoryService.listMedicines();
  }

  createPrescription({ patientId, doctorId, items, idempotencyKey }) {
    if (!patientId || !Array.isArray(items) || items.length === 0) {
      return { status: 400, error: 'INVALID_PAYLOAD', message: 'patientId dan items resep wajib diisi.' };
    }

    for (const item of items) {
      const med = this.inventoryService.getMedicine(item.medicineCode);
      if (!med) {
        return { status: 404, error: 'MEDICINE_NOT_FOUND', message: `Obat ${item.medicineCode} tidak terdaftar.` };
      }
    }

    const created = this.prescriptionService.create({ patientId, doctorId, items, idempotencyKey });
    return {
      status: created.duplicated ? 200 : 201,
      duplicated: created.duplicated,
      prescription: created.prescription
    };
  }

  async dispensePrescription({ prescriptionId, pharmacistId, idempotencyKey }) {
    const result = await this.inventoryService.deductStockAtomic({
      prescriptionId,
      getPrescription: (id) => this.prescriptionService.getById(id),
      onDispenseSuccess: (id) => this.prescriptionService.markDispensed(id),
      idempotencyKey
    });

    if (result.status !== 200) {
      return result;
    }

    return {
      status: 200,
      message: 'Resep berhasil diproses secara atomik.',
      pharmacistId,
      prescription: result.prescription,
      billedItems: result.billedItems,
      totalAmount: result.totalAmount,
      eventId: result.eventId
    };
  }

  listBillingInvoices() {
    return this.billingService.listInvoices();
  }
}

module.exports = EPrescriptionFacade;
