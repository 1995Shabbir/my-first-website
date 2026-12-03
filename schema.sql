CREATE DATABASE IF NOT EXISTS faiz_it_solution
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE faiz_it_solution;

CREATE TABLE IF NOT EXISTS clients (
  client_id VARCHAR(20) NOT NULL,
  registered_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  organization VARCHAR(160) NOT NULL DEFAULT '',
  preferred_contact VARCHAR(20) NOT NULL DEFAULT '',
  consent_captured_at DATETIME(3) NULL,
  client_status VARCHAR(30) NOT NULL DEFAULT 'Registered',
  PRIMARY KEY (client_id),
  UNIQUE KEY uq_clients_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  booking_id VARCHAR(20) NOT NULL,
  client_id VARCHAR(20) NOT NULL,
  requested_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  service VARCHAR(120) NOT NULL,
  details TEXT NOT NULL,
  requested_date DATE NOT NULL,
  preferred_time VARCHAR(40) NOT NULL,
  preferred_contact VARCHAR(20) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Requested',
  PRIMARY KEY (booking_id),
  KEY idx_bookings_client_id (client_id),
  CONSTRAINT fk_bookings_client
    FOREIGN KEY (client_id) REFERENCES clients (client_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS submissions (
  submission_id VARCHAR(20) NOT NULL,
  client_id VARCHAR(20) NULL,
  submission_type VARCHAR(20) NOT NULL,
  submitted_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  email VARCHAR(254) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'New',
  consent_captured_at DATETIME(3) NULL,
  fields_json JSON NOT NULL,
  PRIMARY KEY (submission_id),
  KEY idx_submissions_client_id (client_id),
  KEY idx_submissions_email (email),
  CONSTRAINT fk_submissions_client
    FOREIGN KEY (client_id) REFERENCES clients (client_id)
    ON DELETE CASCADE
) ENGINE=InnoDB;
