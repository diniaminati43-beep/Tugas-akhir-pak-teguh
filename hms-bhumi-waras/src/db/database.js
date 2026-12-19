const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('../security/security');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'hms_bhumi_waras.sqlite');
const SCHEMA_PATH = path.join(__dirname, '..', '..', 'database', 'schema_hms.sql');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function initAndSeedDatabase() {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  const roleCount = db.prepare('SELECT COUNT(*) AS cnt FROM roles').get().cnt;
  if (roleCount > 0) return;

  db.exec('BEGIN IMMEDIATE');
  try {
    // 1. Seed 9 Roles
    const rolesData = [
      ['super_admin', 'Super Admin', 'Akses penuh seluruh modul, pengguna, keamanan, dan cadangan data'],
      ['admin', 'Admin', 'Mengelola operasional rumah sakit dan master data'],
      ['dokter', 'Dokter', 'Mengakses pasien, rekam medis, diagnosis, dan resep elektronik'],
      ['perawat', 'Perawat', 'Mengakses asuhan keperawatan, catatan kondisi, dan rawat inap'],
      ['resepsionis', 'Resepsionis', 'Mengelola pendaftaran pasien dan manajemen antrean'],
      ['apoteker', 'Apoteker', 'Mengelola stok obat, peringatan kedaluwarsa, dan dispensing resep'],
      ['petugas_lab', 'Petugas Laboratorium', 'Mengelola permintaan, hasil, dan validasi pemeriksaan lab'],
      ['kasir', 'Kasir', 'Mengelola rincian tagihan, pembayaran tunai/transfer, dan kuitansi'],
      ['pasien', 'Pasien', 'Melihat profil, jadwal, tagihan, dan ringkasan rekam medis pribadi']
    ];
    const insRole = db.prepare('INSERT INTO roles (code, name, description) VALUES (?, ?, ?)');
    for (const r of rolesData) insRole.run(...r);

    const roleIdByCode = Object.fromEntries(
      db.prepare('SELECT id, code FROM roles').all().map((r) => [r.code, r.id])
    );

    // 2. Seed Specializations
    const specs = [
      ['INT', 'Penyakit Dalam', 'Poli Penyakit Dalam'],
      ['PED', 'Anak', 'Poli Anak'],
      ['OBG', 'Kandungan & Kebidanan', 'Poli Obgyn'],
      ['GEN', 'Dokter Umum', 'Poli Umum'],
      ['CAR', 'Kardiologi', 'Poli Jantung']
    ];
    const insSpec = db.prepare('INSERT INTO specializations (code, name, polyclinic_name) VALUES (?, ?, ?)');
    for (const s of specs) insSpec.run(...s);

    // 3. Seed Doctors & Schedules
    const doctorsData = [
      [1, 'dr. Andi Pratama, Sp.PD', 'STR-33102021001', 'SIP-445/BW/2026-01', '081234567001', 180000, 'aktif'],
      [2, 'dr. Sari Kusuma, Sp.A', 'STR-33102021002', 'SIP-445/BW/2026-02', '081234567002', 175000, 'aktif'],
      [3, 'dr. Hendra Wijaya, Sp.OG', 'STR-33102021003', 'SIP-445/BW/2026-03', '081234567003', 200000, 'aktif'],
      [4, 'dr. Nadia Putri', 'STR-33102021004', 'SIP-445/BW/2026-04', '081234567004', 100000, 'aktif'],
      [5, 'dr. Bagus Santoso, Sp.JP', 'STR-33102021005', 'SIP-445/BW/2026-05', '081234567005', 225000, 'tidak_aktif']
    ];
    const insDoc = db.prepare('INSERT INTO doctors (specialization_id, full_name, str_number, sip_number, phone, consultation_fee, status) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const d of doctorsData) insDoc.run(...d);

    const insSched = db.prepare('INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, quota) VALUES (?, ?, ?, ?, ?)');
    insSched.run(1, 'Senin - Jumat', '08:00', '14:00', 30);
    insSched.run(2, 'Senin - Sabtu', '09:00', '13:00', 25);
    insSched.run(3, 'Selasa - Sabtu', '10:00', '15:00', 20);
    insSched.run(4, 'Setiap Hari', '07:00', '21:00', 50);
    insSched.run(5, 'Senin & Kamis', '16:00', '19:00', 15);

    // 4. Seed Patients
    const patientsData = [
      ['RM-BW-0001', '3320014506900001', 'Siti Rahmawati', 'P', '1990-06-15', '081390112201', 'Jl. Kartini No. 18, Jepara', 'O', 'Alergi Sulfa'],
      ['RM-BW-0002', '3320011203850002', 'Budi Santoso', 'L', '1985-03-12', '081390112202', 'Jl. Pemuda No. 42, Jepara', 'A', 'Tidak ada alergi tercatat'],
      ['RM-BW-0003', '3320012408780003', 'Ahmad Fauzi', 'L', '1978-08-24', '081390112203', 'Jl. Shima No. 9, Jepara', 'B', 'Alergi Penisilin'],
      ['RM-BW-0004', '3320015511960004', 'Dewi Lestari', 'P', '1996-11-15', '081390112204', 'Jl. Diponegoro No. 7, Kudus', 'AB', 'Tidak ada alergi tercatat'],
      ['RM-BW-0005', '3320010901680005', 'Hendra Gunawan', 'L', '1968-01-09', '081390112205', 'Jl. Sultan Hadlirin No. 31, Jepara', 'O', 'Alergi Aspirin']
    ];
    const insPat = db.prepare('INSERT INTO patients (medical_record_no, nik, full_name, gender, birth_date, phone, address, blood_type, allergy_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const p of patientsData) insPat.run(...p);

    // 5. Seed 9 Role Users (Password demo: bhumiwaras123)
    const defaultPwdHash = hashPassword('bhumiwaras123');
    const usersData = [
      [roleIdByCode.super_admin, 'superadmin', 'superadmin@bhumiwaras.id', defaultPwdHash, 'Teguh Prasetyo, M.Kom.', '0811000001', null, null],
      [roleIdByCode.admin, 'admin', 'admin@bhumiwaras.id', defaultPwdHash, 'Rina Wulandari, S.KM.', '0811000002', null, null],
      [roleIdByCode.dokter, 'dokter', 'andi.pratama@bhumiwaras.id', defaultPwdHash, 'dr. Andi Pratama, Sp.PD', '0811000003', null, 1],
      [roleIdByCode.perawat, 'perawat', 'perawat@bhumiwaras.id', defaultPwdHash, 'Ns. Maya Sari, S.Kep.', '0811000004', null, null],
      [roleIdByCode.resepsionis, 'resepsionis', 'resepsionis@bhumiwaras.id', defaultPwdHash, 'Dina Novitasari', '0811000005', null, null],
      [roleIdByCode.apoteker, 'apoteker', 'apoteker@bhumiwaras.id', defaultPwdHash, 'apt. Farhan Hakim, S.Farm.', '0811000006', null, null],
      [roleIdByCode.petugas_lab, 'lab', 'lab@bhumiwaras.id', defaultPwdHash, 'Bambang Tri, A.Md.AK.', '0811000007', null, null],
      [roleIdByCode.kasir, 'kasir', 'kasir@bhumiwaras.id', defaultPwdHash, 'Laila Rahmawati, S.E.', '0811000008', null, null],
      [roleIdByCode.pasien, 'pasien', 'siti.rahmawati@mail.com', defaultPwdHash, 'Siti Rahmawati', '081390112201', 1, null]
    ];
    const insUser = db.prepare('INSERT INTO users (role_id, username, email, password_hash, full_name, phone, linked_patient_id, linked_doctor_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const u of usersData) insUser.run(...u);

    // 6. Seed Registrations & Queues
    const today = new Date().toISOString().slice(0, 10);
    const insReg = db.prepare('INSERT INTO registrations (registration_no, patient_id, doctor_id, specialization_id, visit_date, service_type, complaint, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insReg.run('REG-20261210-001', 1, 1, 1, today, 'rawat_jalan', 'Demam dan nyeri tenggorokan 3 hari', 'selesai', 5);
    insReg.run('REG-20261210-002', 2, 4, 4, today, 'rawat_jalan', 'Pusing dan tekanan darah meningkat', 'berlangsung', 5);
    insReg.run('REG-20261210-003', 3, 1, 1, today, 'rawat_inap', 'Kontrol gula darah & sesak napas', 'berlangsung', 5);
    insReg.run('REG-20261210-004', 4, 2, 2, today, 'rawat_jalan', 'Pemeriksaan rutin pasca pemulihan', 'terdaftar', 5);

    const insQ = db.prepare('INSERT INTO queues (registration_id, polyclinic_name, queue_number, queue_date, status) VALUES (?, ?, ?, ?, ?)');
    insQ.run(1, 'Poli Penyakit Dalam', 'A-001', today, 'selesai');
    insQ.run(2, 'Poli Umum', 'U-001', today, 'diperiksa');
    insQ.run(3, 'Poli Penyakit Dalam', 'A-002', today, 'dipanggil');
    insQ.run(4, 'Poli Anak', 'K-001', today, 'menunggu');

    // 7. Seed Medical Records, Diagnoses, Medicines, Prescriptions
    const insMedRec = db.prepare('INSERT INTO medical_records (patient_id, doctor_id, registration_id, visit_date, chief_complaint, allergy_history, clinical_notes, medical_action, action_fee, vital_signs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insMedRec.run(1, 1, 1, today, 'Demam tinggi & nyeri menelan', 'Alergi Sulfa', 'Faring hiperemis, suhu 38.2 C. Terapi antibiotik non-sulfa.', 'Pemeriksaan Fisik & Terapi Oral', 75000, 'TD 120/80, N 86, S 38.2C');
    insMedRec.run(3, 1, 3, today, 'Kontrol diabetes & lemas', 'Alergi Penisilin', 'GDS 265 mg/dL, perlu observasi rawat inap & penyesuaian insulin.', 'Observasi Rawat Inap & Edukasi Diet', 150000, 'TD 135/85, N 90, S 36.8C');

    const insDiag = db.prepare('INSERT INTO diagnoses (medical_record_id, icd10_code, diagnosis_name, severity) VALUES (?, ?, ?, ?)');
    insDiag.run(1, 'J02.9', 'Faringitis Akut', 'ringan');
    insDiag.run(2, 'E11.9', 'Diabetes Mellitus Tipe 2 Tanpa Komplikasi', 'sedang');

    const insMed = db.prepare('INSERT INTO medicines (medicine_code, name, category, unit, price, stock, min_stock, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insMed.run('OBT-AMX-500', 'Amoxicillin 500mg', 'Antibiotik', 'Strip', 25000, 120, 25, '2027-08-30');
    insMed.run('OBT-PCM-500', 'Paracetamol 500mg', 'Analgesik', 'Strip', 12000, 200, 30, '2027-11-15');
    insMed.run('OBT-INS-100', 'Insulin Pen Rapid 100 IU', 'Antidiabetes', 'Pen', 85000, 10, 15, '2027-03-20'); // Low stock alert!
    insMed.run('OBT-OMZ-20', 'Omeprazole 20mg', 'Gastrointestinal', 'Strip', 18000, 65, 20, '2026-12-28'); // Near expiry alert!
    insMed.run('OBT-CTZ-10', 'Cetirizine 10mg', 'Antihistamin', 'Strip', 15000, 90, 20, '2027-06-10');
    insMed.run('OBT-VITC-500', 'Vitamin C 500mg', 'Suplemen', 'Botol', 35000, 14, 20, '2027-09-01'); // Low stock alert!

    const insRx = db.prepare('INSERT INTO prescriptions (prescription_no, medical_record_id, patient_id, doctor_id, status, notes, dispensed_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insRx.run('RX-BW-0001', 1, 1, 1, 'DISPENSED', 'Habiskan antibiotik sesuai dosis', today + ' 10:15:00');
    insRx.run('RX-BW-0002', 2, 3, 1, 'PENDING', 'Berikan insulin sesuai instruksi DPJP', null);

    const insRxItem = db.prepare('INSERT INTO prescription_items (prescription_id, medicine_id, quantity, dosage) VALUES (?, ?, ?, ?)');
    insRxItem.run(1, 1, 2, '3 x 1 sesudah makan');
    insRxItem.run(1, 2, 1, '3 x 1 bila demam');
    insRxItem.run(2, 3, 2, '2 x 10 IU sebelum makan');

    const insMedTx = db.prepare('INSERT INTO medicine_transactions (medicine_id, prescription_id, tx_type, quantity, unit_price, performed_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insMedTx.run(1, 1, 'OUT', 2, 25000, 6, 'Dispensing resep RX-BW-0001');
    insMedTx.run(2, 1, 'OUT', 1, 12000, 6, 'Dispensing resep RX-BW-0001');

    // 8. Seed Rooms & Admissions
    const insRoom = db.prepare('INSERT INTO rooms (room_number, room_class, daily_rate, capacity, status) VALUES (?, ?, ?, ?, ?)');
    insRoom.run('VIP-101', 'VIP', 1200000, 1, 'terisi');
    insRoom.run('VIP-102', 'VIP', 1200000, 1, 'tersedia');
    insRoom.run('K1-201', 'Kelas 1', 650000, 2, 'tersedia');
    insRoom.run('K2-301', 'Kelas 2', 400000, 4, 'terisi');
    insRoom.run('K3-401', 'Kelas 3', 200000, 6, 'tersedia');
    insRoom.run('K3-402', 'Kelas 3', 200000, 6, 'tersedia');

    const insAdm = db.prepare('INSERT INTO admissions (patient_id, room_id, doctor_id, admit_date, discharge_date, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insAdm.run(3, 1, 1, today, null, 'dirawat', 'Observasi kadar gula darah harian');
    insAdm.run(5, 4, 1, '2026-12-08', null, 'dirawat', 'Pemulihan pasca hipertensi urgensi');

    // 9. Seed Laboratory Requests & Results
    const insLabReq = db.prepare('INSERT INTO laboratory_requests (request_no, patient_id, doctor_id, test_type, request_date, status, lab_fee) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insLabReq.run('LAB-BW-001', 1, 1, 'Darah Lengkap (CBC)', today, 'tervalidasi', 125000);
    insLabReq.run('LAB-BW-002', 3, 1, 'HbA1c & Gula Darah Puasa', today, 'menunggu', 185000);

    const insLabRes = db.prepare('INSERT INTO laboratory_results (lab_request_id, result_summary, reference_range, validated_by, validated_at) VALUES (?, ?, ?, ?, ?)');
    insLabRes.run(1, 'Hb: 13.1 g/dL, Leukosit: 12.400 /uL (sedikit meningkat), Trombosit: 245.000 /uL', 'Hb 12-16 g/dL; Leukosit 4.000-10.000 /uL', 7, today + ' 10:45:00');

    // 10. Seed Invoices & Payments
    const insInv = db.prepare('INSERT INTO invoices (invoice_no, patient_id, registration_id, consultation_fee, action_fee, room_fee, medicine_fee, lab_fee, total_amount, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    // Invoice 1: Siti Rahmawati (lunas)
    insInv.run('INV-BW-0001', 1, 1, 180000, 75000, 0, 62000, 125000, 442000, 'lunas');
    // Invoice 2: Ahmad Fauzi (belum lunas, menunggu obat & rawat inap)
    insInv.run('INV-BW-0002', 3, 3, 180000, 150000, 1200000, 0, 185000, 1715000, 'belum_lunas');

    const insPay = db.prepare('INSERT INTO payments (invoice_id, payment_no, amount, method, paid_by) VALUES (?, ?, ?, ?, ?)');
    insPay.run(1, 'PAY-BW-0001', 442000, 'transfer', 8);

    // 11. Seed Settings & Activity Logs
    const insSet = db.prepare('INSERT INTO hospital_settings (key, value) VALUES (?, ?)');
    insSet.run('hospital_name', 'RUMAH SAKIT BHUMI WARAS');
    insSet.run('hospital_subtitle', 'Bhumi Waras International Hospital');
    insSet.run('tagline', 'Peduli • Melayani • Menyehatkan');
    insSet.run('address', 'Jl. Kesehatan Raya No. 1, Jepara, Jawa Tengah');
    insSet.run('phone', '(0291) 555-0199');
    insSet.run('default_language', 'id');

    const insLog = db.prepare('INSERT INTO activity_logs (user_id, username, role_code, action, module, target_id, details) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insLog.run(6, 'apoteker', 'apoteker', 'DISPENSE_RX', 'pharmacy', 'RX-BW-0001', 'Pengeluaran obat atomik sukses untuk Siti Rahmawati');
    insLog.run(7, 'lab', 'petugas_lab', 'VALIDATE_LAB', 'laboratory', 'LAB-BW-001', 'Hasil Darah Lengkap divalidasi');
    insLog.run(8, 'kasir', 'kasir', 'PAYMENT_CONFIRMED', 'billing', 'INV-BW-0001', 'Pembayaran transfer Rp 442.000 lunas');

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function logActivity(user, action, module, targetId, details) {
  db.prepare(
    'INSERT INTO activity_logs (user_id, username, role_code, action, module, target_id, details) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    user ? user.id : null,
    user ? user.username : 'system',
    user ? user.role : 'system',
    action,
    module,
    targetId ? String(targetId) : null,
    details || ''
  );
}

module.exports = { db, DB_PATH, initAndSeedDatabase, logActivity };
