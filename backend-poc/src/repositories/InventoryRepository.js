const { IInventoryRepo } = require('../interfaces/contracts');

/**
 * InventoryRepository — Implementasi Repository Pattern + Information Hiding (David Parnas).
 * Struktur internal tabel stok (#internalStockTable) disembunyikan sepenuhnya.
 * Perubahan nama kolom internal (mis. stock_on_hand -> qty_available) tidak akan memengaruhi
 * PrescriptionService maupun BillingService.
 */
class InventoryRepository extends IInventoryRepo {
  /** @type {Map<string, {sku: string, label_obat: string, stock_on_hand: number, unit_price_idr: number, batch_lot: string}>} */
  #internalStockTable;

  constructor() {
    super();
    this.#internalStockTable = new Map([
      ['OBT-AMX-500', { sku: 'OBT-AMX-500', label_obat: 'Amoxicillin 500mg', stock_on_hand: 500000, unit_price_idr: 2500, batch_lot: 'BW-2026-A1' }],
      ['OBT-PCM-500', { sku: 'OBT-PCM-500', label_obat: 'Paracetamol 500mg', stock_on_hand: 500000, unit_price_idr: 1500, batch_lot: 'BW-2026-P2' }],
      ['OBT-LIMITED-10', { sku: 'OBT-LIMITED-10', label_obat: 'Insulin Pen (Stok Terbatas)', stock_on_hand: 10, unit_price_idr: 85000, batch_lot: 'BW-2026-L1' }]
    ]);
  }

  /**
   * Mengembalikan DTO publik tanpa membocorkan field internal seperti batch_lot.
   * @param {string} medicineCode
   */
  findByCode(medicineCode) {
    const row = this.#internalStockTable.get(medicineCode);
    if (!row) return null;
    return {
      medicineCode: row.sku,
      medicineName: row.label_obat,
      availableQty: row.stock_on_hand,
      unitPrice: row.unit_price_idr
    };
  }

  listAll() {
    return Array.from(this.#internalStockTable.keys()).map((code) => this.findByCode(code));
  }

  /**
   * Memotong stok seluruh item secara all-or-nothing (atomik).
   * @param {Array<{medicineCode: string, quantity: number}>} items
   */
  atomicDeduct(items) {
    // Fase 1: Validasi seluruh item sebelum menulis mutasi apa pun
    const snapshots = [];
    for (const item of items) {
      const row = this.#internalStockTable.get(item.medicineCode);
      if (!row) {
        return { ok: false, reason: 'MEDICINE_NOT_FOUND', message: `Obat ${item.medicineCode} tidak ditemukan.` };
      }
      if (item.quantity <= 0 || row.stock_on_hand < item.quantity) {
        return {
          ok: false,
          reason: 'INSUFFICIENT_STOCK',
          message: `Stok ${row.label_obat} tidak mencukupi (tersisa ${row.stock_on_hand}).`
        };
      }
      snapshots.push({ row, qty: item.quantity });
    }

    // Fase 2: Mutasi stok setelah seluruh validasi lolos
    const billedItems = snapshots.map(({ row, qty }) => {
      row.stock_on_hand -= qty;
      return {
        medicineCode: row.sku,
        medicineName: row.label_obat,
        qty,
        unitPrice: row.unit_price_idr,
        remainingStock: row.stock_on_hand
      };
    });

    return { ok: true, billedItems };
  }
}

module.exports = InventoryRepository;
