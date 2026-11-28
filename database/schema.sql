CREATE DATABASE IF NOT EXISTS dompetku_user_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dompetku_user_db;

CREATE TABLE IF NOT EXISTS transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    amount DECIMAL(14, 2) NOT NULL CHECK (amount > 0),
    type ENUM('income', 'expense') NOT NULL,
    category VARCHAR(60) NOT NULL,
    transaction_date DATE NOT NULL,
    note VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_transaction_date (transaction_date),
    INDEX idx_transaction_type (type)
) ENGINE=InnoDB;