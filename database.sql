CREATE DATABASE IF NOT EXISTS medicine_expiry
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE medicine_expiry;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('shopkeeper', 'customer') NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medicines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  batch_no VARCHAR(80) NOT NULL,
  expiry_date DATE NOT NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  price DECIMAL(10, 2) UNSIGNED NOT NULL DEFAULT 0.00,
  shopkeeper_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_medicines_expiry (expiry_date),
  INDEX idx_medicines_name (name),
  CONSTRAINT fk_medicines_shopkeeper
    FOREIGN KEY (shopkeeper_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reminders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  medicine_name VARCHAR(160) NOT NULL,
  remind_date DATE NOT NULL,
  message VARCHAR(500) NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_reminders_customer_date (customer_id, remind_date),
  CONSTRAINT fk_reminders_customer
    FOREIGN KEY (customer_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

-- Demo accounts use scrypt hashes; both passwords are shown in the project login page.
INSERT INTO users (name, email, password, role) VALUES
  ('Demo Shopkeeper', 'shopkeeper@example.com',
   'scrypt$bWVkaWNpbmUtZXhwaXJ5LXNob3AtZGVtbw==$150c7e16e22c5e8dd040c240f9747e71e7c4bc8c75a286a8705df9d4eadb50db930facb15fe4497bd7e7c31195ca7b1ee7f777611b16e3b8134c0c6393efd513',
   'shopkeeper'),
  ('Demo Customer', 'customer@example.com',
   'scrypt$bWVkaWNpbmUtZXhwaXJ5LWN1c3RvbWVyLWRlbW8=$4ce999c5cf5b0768d4976cfa63d7f95ed6d163113587204c3d6ae662f153c870ff6ea1d7646e7160e4236f3914d2de2a847ecf354829dec4c706534f5ccaa7b5',
   'customer')
ON DUPLICATE KEY UPDATE email = VALUES(email);

INSERT INTO medicines (name, batch_no, expiry_date, stock, price, shopkeeper_id)
SELECT 'Vitamin C', 'VC-2026-01', DATE_ADD(CURDATE(), INTERVAL 14 DAY), 50, 8.99, id
FROM users WHERE email = 'shopkeeper@example.com'
  AND NOT EXISTS (SELECT 1 FROM medicines WHERE batch_no = 'VC-2026-01');

INSERT INTO medicines (name, batch_no, expiry_date, stock, price, shopkeeper_id)
SELECT 'Paracetamol', 'PA-2026-02', DATE_ADD(CURDATE(), INTERVAL 90 DAY), 120, 4.50, id
FROM users WHERE email = 'shopkeeper@example.com'
  AND NOT EXISTS (SELECT 1 FROM medicines WHERE batch_no = 'PA-2026-02');
