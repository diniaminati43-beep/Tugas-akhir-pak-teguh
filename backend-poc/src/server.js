const http = require('http');
const fs = require('fs');
const path = require('path');
const DomainEventBus = require('./events/DomainEventBus');
const InventoryRepository = require('./repositories/InventoryRepository');
const PrescriptionRepository = require('./repositories/PrescriptionRepository');
const BillingRepository = require('./repositories/BillingRepository');
const InventoryService = require('./services/InventoryService');
const PrescriptionService = require('./services/PrescriptionService');
const BillingService = require('./services/BillingService');
const EPrescriptionFacade = require('./facade/EPrescriptionFacade');
const { signJwt, authorize } = require('./middleware/authMiddleware');

// Composition Root: merakit seluruh komponen secara modular (Dependency Injection)
const eventBus = new DomainEventBus();
const inventoryRepo = new InventoryRepository();
const prescriptionRepo = new PrescriptionRepository();
const billingRepo = new BillingRepository();

const inventoryService = new InventoryService(inventoryRepo, eventBus);
const prescriptionService = new PrescriptionService(prescriptionRepo);
const billingService = new BillingService(billingRepo);

// Daftarkan BillingService sebagai Observer dari PrescriptionDispensedEvent
eventBus.subscribe('PrescriptionDispensedEvent', (dto) => billingService.onPrescriptionDispensed(dto));

const facade = new EPrescriptionFacade(prescriptionService, inventoryService, billingService);

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_err) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    return sendJson(res, 204, {});
  }

  const urlPath = (req.url || '/').split('?')[0];

  try {
    if (req.method === 'GET' && urlPath === '/') {
      const htmlPath = path.join(__dirname, '..', '..', 'prototype', 'index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (req.method === 'GET' && urlPath === '/health') {
      return sendJson(res, 200, { status: 'UP', service: 'SIMRS RS Bhumi Waras E-Prescription PoC' });
    }

    // Endpoint penerbitan JWT untuk simulasi login Dokter / Apoteker / Billing
    if (req.method === 'POST' && urlPath === '/api/auth/token') {
      const body = await readJsonBody(req);
      const role = body.role || 'ROLE_DOCTOR';
      const sub = body.userId || 'USR-001';
      return sendJson(res, 200, {
        tokenType: 'Bearer',
        accessToken: signJwt({ sub, role }),
        role
      });
    }

    if (req.method === 'GET' && urlPath === '/api/medicines') {
      const auth = authorize(req, ['ROLE_DOCTOR', 'ROLE_PHARMACIST', 'ROLE_ADMIN']);
      if (!auth.ok) return sendJson(res, auth.status, auth);
      return sendJson(res, 200, { data: facade.listMedicines() });
    }

    if (req.method === 'POST' && urlPath === '/api/prescriptions') {
      const auth = authorize(req, ['ROLE_DOCTOR']);
      if (!auth.ok) return sendJson(res, auth.status, auth);

      const body = await readJsonBody(req);
      const result = facade.createPrescription({
        patientId: body.patientId,
        doctorId: auth.user.sub,
        items: body.items,
        idempotencyKey: body.idempotencyKey
      });
      return sendJson(res, result.status, result);
    }

    const dispenseMatch = urlPath.match(/^\/api\/prescriptions\/([^/]+)\/dispense$/);
    if (req.method === 'POST' && dispenseMatch) {
      const auth = authorize(req, ['ROLE_PHARMACIST']);
      if (!auth.ok) return sendJson(res, auth.status, auth);

      const body = await readJsonBody(req);
      const result = await facade.dispensePrescription({
        prescriptionId: dispenseMatch[1],
        pharmacistId: auth.user.sub,
        idempotencyKey: body.idempotencyKey
      });
      return sendJson(res, result.status, result);
    }

    if (req.method === 'GET' && urlPath === '/api/billing/invoices') {
      const auth = authorize(req, ['ROLE_BILLING', 'ROLE_ADMIN']);
      if (!auth.ok) return sendJson(res, auth.status, auth);
      return sendJson(res, 200, { data: facade.listBillingInvoices() });
    }

    return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' });
  } catch (err) {
    if (err.message === 'INVALID_JSON') {
      return sendJson(res, 400, { error: 'INVALID_JSON', message: 'Format JSON tidak valid.' });
    }
    return sendJson(res, 500, { error: 'INTERNAL_ERROR', message: err.message });
  }
});

const PORT = Number(process.env.PORT || 3000);
server.keepAliveTimeout = 60000;
server.listen(PORT, () => {
  console.log(`SIMRS RS Bhumi Waras PoC API berjalan di http://localhost:${PORT}`);
});
