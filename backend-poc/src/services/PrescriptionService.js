const crypto = require('crypto');

/**
 * PrescriptionService — High Cohesion khusus pengelolaan siklus hidup resep elektronik.
 */
class PrescriptionService {
  /**
   * @param {import('../repositories/PrescriptionRepository')} prescriptionRepo
   */
  constructor(prescriptionRepo) {
    this.prescriptionRepo = prescriptionRepo;
  }

  create({ patientId, doctorId, items, idempotencyKey }) {
    if (idempotencyKey) {
      const existing = this.prescriptionRepo.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        return { duplicated: true, prescription: existing };
      }
    }

    const prescription = {
      id: `RX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      patientId,
      doctorId,
      items,
      idempotencyKey: idempotencyKey || null,
      status: 'PENDING_DISPENSE',
      createdAt: new Date().toISOString()
    };

    return { duplicated: false, prescription: this.prescriptionRepo.save(prescription) };
  }

  getById(id) {
    return this.prescriptionRepo.findById(id);
  }

  markDispensed(id) {
    return this.prescriptionRepo.updateStatus(id, 'DISPENSED');
  }
}

module.exports = PrescriptionService;
