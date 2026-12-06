-- Attendify database (MySQL 8.0+)
-- WARNING: running this file again drops and recreates all Attendify tables.
CREATE DATABASE IF NOT EXISTS attendify CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE attendify;

DROP TABLE IF EXISTS biometric_logs;
DROP TABLE IF EXISTS employee_biometrics;
DROP TABLE IF EXISTS biometric_devices;
DROP TABLE IF EXISTS leave_requests;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS shifts;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS settings;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  token_version INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE shifts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE employees (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL,
  department_id INT UNSIGNED NOT NULL,
  designation VARCHAR(100) NOT NULL,
  joining_date DATE NOT NULL,
  shift_id INT UNSIGNED NOT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE RESTRICT,
  INDEX idx_employee_name (full_name),
  INDEX idx_employee_status (status)
);

CREATE TABLE attendance (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  shift_id INT UNSIGNED NULL,
  status ENUM('present','absent','half_day','leave') NOT NULL,
  check_in TIME NULL,
  check_out TIME NULL,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  late_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL,
  UNIQUE KEY uq_employee_date (employee_id, attendance_date),
  INDEX idx_attendance_date_status (attendance_date, status)
);

CREATE TABLE leave_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(255) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  source ENUM('request','register') NOT NULL DEFAULT 'request',
  reviewed_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  CHECK (end_date >= start_date),
  INDEX idx_leave_employee_dates (employee_id, start_date, end_date)
);

-- Single-row configuration table
CREATE TABLE settings (
  id TINYINT UNSIGNED PRIMARY KEY,
  company_name VARCHAR(120) NOT NULL,
  company_email VARCHAR(150) NOT NULL DEFAULT '',
  company_phone VARCHAR(20) NOT NULL DEFAULT '',
  company_address VARCHAR(255) NOT NULL DEFAULT '',
  grace_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  half_day_hours DECIMAL(4,2) NOT NULL DEFAULT 4.00,
  weekly_off_days VARCHAR(20) NOT NULL DEFAULT '0',  -- 0 = Sunday ... 6 = Saturday
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Biometric hardware terminals & kiosks
CREATE TABLE biometric_devices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  location VARCHAR(120) NOT NULL,
  device_type ENUM('zkteco_push','hikvision_isapi','webauthn_kiosk','rest_webhook') NOT NULL DEFAULT 'webauthn_kiosk',
  capabilities VARCHAR(80) NOT NULL DEFAULT 'face,fingerprint,id_proof',
  api_key VARCHAR(128) NOT NULL,
  status ENUM('online','offline','maintenance') NOT NULL DEFAULT 'online',
  last_heartbeat DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Multi-modal biometric templates & ID proof credentials per employee
CREATE TABLE employee_biometrics (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL UNIQUE,
  id_proof_type VARCHAR(40) NULL,
  id_proof_number VARCHAR(64) NULL,
  id_proof_hash VARCHAR(128) NULL,
  badge_uid VARCHAR(64) NULL UNIQUE,
  fingerprint_template VARCHAR(255) NULL,
  webauthn_credential_id VARCHAR(255) NULL,
  face_descriptor LONGTEXT NULL,
  face_enrolled_at DATETIME NULL,
  fingerprint_enrolled_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  INDEX idx_bio_id_hash (id_proof_hash),
  INDEX idx_bio_fp (fingerprint_template)
);

-- Immutable biometric hardware & kiosk audit log
CREATE TABLE biometric_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id INT UNSIGNED NULL,
  employee_id INT UNSIGNED NULL,
  verification_method ENUM('face','fingerprint','id_proof','multi_factor') NOT NULL,
  event_type ENUM('check_in','check_out','rejected','duplicate_blocked') NOT NULL,
  confidence_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  liveness_passed BOOLEAN NOT NULL DEFAULT TRUE,
  anomaly_flag BOOLEAN NOT NULL DEFAULT FALSE,
  anomaly_reason VARCHAR(255) NULL,
  raw_identifier VARCHAR(120) NULL,
  scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (device_id) REFERENCES biometric_devices(id) ON DELETE SET NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
  INDEX idx_bio_log_scanned (scanned_at),
  INDEX idx_bio_log_emp (employee_id, scanned_at)
);

-- ---------------- Required defaults ----------------
INSERT INTO settings (id, company_name, company_email) VALUES (1, 'My Company', 'hr@example.com');
INSERT INTO departments (id, name) VALUES (1,'Engineering'),(2,'Human Resources'),(3,'Sales'),(4,'Finance'),(5,'Operations');
INSERT INTO shifts (id, name, start_time, end_time) VALUES
  (1,'Morning Shift','09:00','18:00'),(2,'Evening Shift','14:00','23:00'),(3,'Night Shift','22:00','07:00');
