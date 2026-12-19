/**
 * Kontrak Antarmuka (Provided & Required Interfaces) — Minggu 2 & 3
 * Memenuhi standar IEEE 42010 dan Modularitas David Parnas (Information Hiding & Low Coupling).
 */

/**
 * @typedef {Object} BillingItemDTO
 * @property {string} medicineCode
 * @property {string} medicineName
 * @property {number} qty
 * @property {number} unitPrice
 */

/**
 * @typedef {Object} BillingDTO
 * @property {string} eventId
 * @property {string} prescriptionId
 * @property {string} patientId
 * @property {string} dispensedAt
 * @property {BillingItemDTO[]} items
 * @property {number} totalAmount
 */

/**
 * Kontrak Repository Stok Obat (IInventoryRepo).
 * Menyembunyikan detail tabel basis data internal dari seluruh service lain.
 */
class IInventoryRepo {
  findByCode(_medicineCode) { throw new Error('Not implemented: findByCode'); }
  listAll() { throw new Error('Not implemented: listAll'); }
  atomicDeduct(_items) { throw new Error('Not implemented: atomicDeduct'); }
}

/**
 * Kontrak Repository Resep (IPrescriptionRepo).
 */
class IPrescriptionRepo {
  save(_prescription) { throw new Error('Not implemented: save'); }
  findById(_id) { throw new Error('Not implemented: findById'); }
  findByIdempotencyKey(_key) { throw new Error('Not implemented: findByIdempotencyKey'); }
  updateStatus(_id, _status) { throw new Error('Not implemented: updateStatus'); }
}

/**
 * Kontrak Observer Billing (IBillingObserver).
 */
class IBillingObserver {
  onPrescriptionDispensed(_billingDto) { throw new Error('Not implemented: onPrescriptionDispensed'); }
}

module.exports = {
  IInventoryRepo,
  IPrescriptionRepo,
  IBillingObserver
};
