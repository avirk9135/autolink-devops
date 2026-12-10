-- ============================================================
--  AutoLink Database Setup
--  Run this in phpMyAdmin or MySQL CLI before launching the app
-- ============================================================

CREATE DATABASE IF NOT EXISTS autolink CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE autolink;

-- ── Users (customers & dealers) ──────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100)  NOT NULL,
    email         VARCHAR(150)  NOT NULL UNIQUE,
    password      VARCHAR(255)  NOT NULL,          -- bcrypt hash
    role          ENUM('customer','dealer') NOT NULL DEFAULT 'customer',
    dealer_address VARCHAR(255) DEFAULT NULL,
    dealer_iban   VARCHAR(50)   DEFAULT NULL,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ── Cars ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cars (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    dealer_id     INT NOT NULL,
    name          VARCHAR(100)  NOT NULL,
    category      VARCHAR(50)   NOT NULL,           -- Sports, Sedan, SUV …
    year          YEAR          NOT NULL,
    transmission  ENUM('Automatic','Manual') NOT NULL DEFAULT 'Automatic',
    location      VARCHAR(150)  NOT NULL,
    price_per_day DECIMAL(10,2) NOT NULL,
    status        ENUM('active','rented') NOT NULL DEFAULT 'active',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dealer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Bookings ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookings (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    car_id        INT NOT NULL,
    customer_id   INT NOT NULL,
    pickup_date   DATE NOT NULL,
    rental_days   INT NOT NULL,
    total_cost    DECIMAL(10,2) NOT NULL,
    status        ENUM('pending','confirmed','completed','cancelled') NOT NULL DEFAULT 'confirmed',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (car_id)       REFERENCES cars(id)  ON DELETE CASCADE,
    FOREIGN KEY (customer_id)  REFERENCES users(id) ON DELETE CASCADE
);

-- ── Sample seed data ──────────────────────────────────────────
-- Demo dealer  (password: password)
INSERT INTO users (name, email, password, role, dealer_address, dealer_iban) VALUES
('Ahmad Khan', 'dealer@autolink.com',
 '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
 'dealer', '123 Dealer Lane, Lahore', 'PK36SCBL0000001123456702');

-- Demo customer (password: password)
INSERT INTO users (name, email, password, role) VALUES
('Sara Ahmed', 'customer@autolink.com',
 '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
 'customer');

-- Sample cars (dealer_id = 1)
INSERT INTO cars (dealer_id, name, category, year, transmission, location, price_per_day, status) VALUES
(1, 'Porsche 911',    'Sports', 2023, 'Automatic', 'Lahore',     320.00, 'active'),
(1, 'BMW M3',         'Sedan',  2022, 'Automatic', 'Karachi',    280.00, 'rented'),
(1, 'Mercedes GLE',   'SUV',    2023, 'Automatic', 'Islamabad',  250.00, 'active'),
(1, 'Audi RS6',       'Wagon',  2022, 'Automatic', 'Lahore',     300.00, 'active');

-- Sample booking
INSERT INTO bookings (car_id, customer_id, pickup_date, rental_days, total_cost, status) VALUES
(2, 2, CURDATE(), 3, 840.00, 'confirmed');
