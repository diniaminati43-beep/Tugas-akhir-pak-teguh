/**
 * DomainEventBus — Implementasi Observer Pattern.
 * Memutus ketergantungan langsung (Low Coupling) antara Modul Farmasi dan Modul Billing.
 */
class DomainEventBus {
  constructor() {
    /** @type {Map<string, Function[]>} */
    this.listeners = new Map();
  }

  /**
   * Mendaftarkan subscriber/observer untuk tipe event tertentu.
   * @param {string} eventName
   * @param {Function} handler
   */
  subscribe(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, []);
    }
    this.listeners.get(eventName).push(handler);
  }

  /**
   * Menerbitkan domain event ke seluruh observer terdaftar tanpa mengetahui implementasi internal mereka.
   * @param {string} eventName
   * @param {Object} payloadDTO
   */
  publish(eventName, payloadDTO) {
    const handlers = this.listeners.get(eventName) || [];
    for (const handler of handlers) {
      handler(payloadDTO);
    }
  }
}

module.exports = DomainEventBus;
