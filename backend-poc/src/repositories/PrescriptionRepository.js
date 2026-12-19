const { IPrescriptionRepo } = require('../interfaces/contracts');

/**
 * PrescriptionRepository — Menyembunyikan penyimpanan resep elektronik.
 */
class PrescriptionRepository extends IPrescriptionRepo {
  #prescriptions = new Map();
  #idempotencyIndex = new Map();

  save(prescription) {
    this.#prescriptions.set(prescription.id, { ...prescription });
    if (prescription.idempotencyKey) {
      this.#idempotencyIndex.set(prescription.idempotencyKey, prescription.id);
    }
    return { ...prescription };
  }

  findById(id) {
    const found = this.#prescriptions.get(id);
    return found ? { ...found } : null;
  }

  findByIdempotencyKey(key) {
    const id = this.#idempotencyIndex.get(key);
    return id ? this.findById(id) : null;
  }

  updateStatus(id, status) {
    const found = this.#prescriptions.get(id);
    if (!found) return null;
    found.status = status;
    found.dispensedAt = new Date().toISOString();
    return { ...found };
  }
}

module.exports = PrescriptionRepository;
