/**
 * BillingRepository — Penyimpanan faktur tagihan yang terisolasi total dari DB Farmasi.
 */
class BillingRepository {
  #invoices = [];

  saveInvoice(invoice) {
    this.#invoices.unshift(invoice);
    // Jaga batas memori pada PoC saat uji beban ribuan request
    if (this.#invoices.length > 500) {
      this.#invoices.length = 500;
    }
    return invoice;
  }

  listInvoices() {
    return [...this.#invoices];
  }
}

module.exports = BillingRepository;
