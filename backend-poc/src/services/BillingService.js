const crypto = require('crypto');
const { IBillingObserver } = require('../interfaces/contracts');

/**
 * BillingService — Observer yang menerima BillingDTO tanpa mengetahui struktur tabel stok obat.
 */
class BillingService extends IBillingObserver {
  /**
   * @param {import('../repositories/BillingRepository')} billingRepo
   */
  constructor(billingRepo) {
    super();
    this.billingRepo = billingRepo;
  }

  /**
   * Dipanggil otomatis oleh DomainEventBus saat resep selesai dipotong stoknya.
   * @param {import('../interfaces/contracts').BillingDTO} billingDto
   */
  onPrescriptionDispensed(billingDto) {
    const invoice = {
      invoiceId: `INV-BW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      prescriptionId: billingDto.prescriptionId,
      patientId: billingDto.patientId,
      items: billingDto.items,
      totalAmount: billingDto.totalAmount,
      status: 'INVOICE_CREATED',
      createdAt: billingDto.dispensedAt
    };
    return this.billingRepo.saveInvoice(invoice);
  }

  listInvoices() {
    return this.billingRepo.listInvoices();
  }
}

module.exports = BillingService;
