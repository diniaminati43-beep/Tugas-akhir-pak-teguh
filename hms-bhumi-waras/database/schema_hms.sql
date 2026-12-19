-- ============================================================================
-- SCHEMA DATABASE HOSPITAL MANAGEMENT SYSTEM — RUMAH SAKIT BHUMI WARAS
-- 20 Tabel Relasional Utama (SQLite 3 / Node.js node:sqlite)
-- ============================================================================
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  two_factor_enabled INTEGER NOT NULL DEFAULT 0,
  linked_patient_id INTEGER,
  linked_doctor_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS specializations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  polyclinic_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS doctors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  specialization_id INTEGER NOT NULL,
  full_name TEXT NOT NULL,
  str_number TEXT NOT NULL UNIQUE,
  sip_number TEXT NOT NULL UNIQUE,
  phone TEXT,
  photo_url TEXT,
  consultation_fee REAL NOT NULL DEFAULT 150000,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tidak_aktif')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (specialization_id) REFERENCES specializations(id)
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL,
  day_of_week TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  quota INTEGER NOT NULL DEFAULT 30,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medical_record_no TEXT NOT NULL UNIQUE,
  nik TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('L', 'P')),
  birth_date TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  blood_type TEXT,
  allergy_notes TEXT DEFAULT 'Tidak ada alergi tercatat',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_no TEXT NOT NULL UNIQUE,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  specialization_id INTEGER NOT NULL,
  visit_date TEXT NOT NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('rawat_jalan', 'rawat_inap')),
  complaint TEXT,
  status TEXT NOT NULL DEFAULT 'terdaftar' CHECK (status IN ('terdaftar', 'berlangsung', 'selesai', 'batal')),
  created_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (specialization_id) REFERENCES specializations(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS queues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id INTEGER NOT NULL UNIQUE,
  polyclinic_name TEXT NOT NULL,
  queue_number TEXT NOT NULL,
  queue_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'dipanggil', 'diperiksa', 'selesai')),
  called_at TEXT,
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS medical_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  registration_id INTEGER,
  visit_date TEXT NOT NULL,
  chief_complaint TEXT NOT NULL,
  allergy_history TEXT,
  clinical_notes TEXT,
  medical_action TEXT,
  action_fee REAL NOT NULL DEFAULT 0,
  vital_signs TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (registration_id) REFERENCES registrations(id)
);

CREATE TABLE IF NOT EXISTS diagnoses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medical_record_id INTEGER NOT NULL,
  icd10_code TEXT NOT NULL,
  diagnosis_name TEXT NOT NULL,
  severity TEXT DEFAULT 'ringan',
  FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'Strip',
  price REAL NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 20,
  expiry_date TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prescription_no TEXT NOT NULL UNIQUE,
  medical_record_id INTEGER NOT NULL,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPENSED', 'CANCELLED')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  dispensed_at TEXT,
  FOREIGN KEY (medical_record_id) REFERENCES medical_records(id) ON DELETE CASCADE,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id)
);

CREATE TABLE IF NOT EXISTS medicine_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL,
  prescription_id INTEGER,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('IN', 'OUT')),
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  performed_by INTEGER,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
  FOREIGN KEY (performed_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_number TEXT NOT NULL UNIQUE,
  room_class TEXT NOT NULL CHECK (room_class IN ('VIP', 'Kelas 1', 'Kelas 2', 'Kelas 3')),
  daily_rate REAL NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'tersedia' CHECK (status IN ('tersedia', 'terisi', 'perawatan'))
);

CREATE TABLE IF NOT EXISTS admissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  room_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  admit_date TEXT NOT NULL,
  discharge_date TEXT,
  status TEXT NOT NULL DEFAULT 'dirawat' CHECK (status IN ('dirawat', 'pulang')),
  notes TEXT,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id)
);

CREATE TABLE IF NOT EXISTS laboratory_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_no TEXT NOT NULL UNIQUE,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  test_type TEXT NOT NULL,
  request_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'diproses', 'selesai', 'tervalidasi')),
  lab_fee REAL NOT NULL DEFAULT 125000,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id)
);

CREATE TABLE IF NOT EXISTS laboratory_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lab_request_id INTEGER NOT NULL UNIQUE,
  result_summary TEXT NOT NULL,
  reference_range TEXT,
  validated_by INTEGER,
  validated_at TEXT,
  FOREIGN KEY (lab_request_id) REFERENCES laboratory_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (validated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT NOT NULL UNIQUE,
  patient_id INTEGER NOT NULL,
  registration_id INTEGER,
  consultation_fee REAL NOT NULL DEFAULT 0,
  action_fee REAL NOT NULL DEFAULT 0,
  room_fee REAL NOT NULL DEFAULT 0,
  medicine_fee REAL NOT NULL DEFAULT 0,
  lab_fee REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'belum_lunas' CHECK (status IN ('belum_lunas', 'lunas')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (registration_id) REFERENCES registrations(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  payment_no TEXT NOT NULL UNIQUE,
  amount REAL NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('tunai', 'transfer')),
  paid_by INTEGER,
  paid_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  FOREIGN KEY (paid_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT,
  role_code TEXT,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Tabel pendukung resep item & profil pengaturan RS
CREATE TABLE IF NOT EXISTS prescription_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prescription_id INTEGER NOT NULL,
  medicine_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  dosage TEXT NOT NULL,
  FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE,
  FOREIGN KEY (medicine_id) REFERENCES medicines(id)
);

CREATE TABLE IF NOT EXISTS hospital_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
