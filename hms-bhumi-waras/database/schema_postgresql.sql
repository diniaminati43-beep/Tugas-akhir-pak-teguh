-- ============================================================================
-- REFERENSI DDL POSTGRESQL — RUMAH SAKIT BHUMI WARAS (PRODUCTION MIGRATION)
-- Selaras dengan 20 tabel relasional di database/schema_hms.sql
-- ============================================================================
CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  description TEXT
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  role_id INT NOT NULL REFERENCES roles(id),
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Catatan: Tabel specializations, doctors, schedules, patients, registrations,
-- queues, medical_records, diagnoses, medicines, prescriptions, medicine_transactions,
-- rooms, admissions, laboratory_requests, laboratory_results, invoices, payments,
-- dan activity_logs menggunakan struktur relasional identik dengan schema_hms.sql.
