-- Safe to run on an existing database. Creates missing tables only; never deletes data.
-- Ate My's Kakanin - database schema (MySQL / MariaDB, XAMPP + phpMyAdmin)
-- Import via phpMyAdmin: Import tab -> choose this file -> Go

CREATE DATABASE IF NOT EXISTS kakanin
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE kakanin;

-- ---------------------------------------------------------
-- users: customers (phone login) and the owner
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  phone                 VARCHAR(20)  NOT NULL,
  name                  VARCHAR(100) NOT NULL,
  email                 VARCHAR(254) NULL,
  email_verified_at     DATETIME NULL,
  email_notifications   TINYINT(1) NOT NULL DEFAULT 1,
  password_hash         VARCHAR(255) NOT NULL,
  role                  ENUM('customer','owner') NOT NULL DEFAULT 'customer',
  created_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_phone (phone),
  KEY idx_users_email (email)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- products: kakanin varieties
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name         VARCHAR(100) NOT NULL,
  description  TEXT NULL,
  image        VARCHAR(255) NULL,
  allergens    VARCHAR(255) NULL,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  is_seasonal  TINYINT(1) NOT NULL DEFAULT 0,
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_name (name)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- packages: tray / bilao sizes and prices
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS packages (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(100) NOT NULL,
  pieces     INT UNSIGNED NOT NULL,
  price      DECIMAL(10,2) NOT NULL,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_packages_name (name)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- bulk_discounts: discount depends on total quantity of trays
-- (empty until the owner gives the tiers)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS bulk_discounts (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  min_quantity INT UNSIGNED NOT NULL,
  percent_off  DECIMAL(5,2) NOT NULL,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_discount_min_qty (min_quantity)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- orders
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL,
  pickup_date        DATE NOT NULL,
  pickup_time        TIME NULL,
  payment_method     ENUM('gcash','cash','maribank') NOT NULL DEFAULT 'cash',
  fulfillment        ENUM('pickup','delivery') NOT NULL DEFAULT 'pickup',
  delivery_barangay  VARCHAR(80) NULL,
  delivery_address   VARCHAR(255) NULL,
  delivery_landmark  VARCHAR(255) NULL,
  delivery_fee       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  subtotal           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  discount           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status             ENUM('pending','confirmed','ready','completed','cancelled') NOT NULL DEFAULT 'pending',
  notes              TEXT NULL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_orders_user (user_id),
  KEY idx_orders_status (status),
  KEY idx_orders_pickup_date (pickup_date),
  KEY idx_orders_fulfillment (fulfillment),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- order_items: one row per tray/bilao size in an order
-- unit_price is copied at checkout so later price edits
-- do not change past orders
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   INT UNSIGNED NOT NULL,
  package_id INT UNSIGNED NOT NULL,
  quantity   INT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_items_order (order_id),
  KEY idx_items_package (package_id),
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_items_package FOREIGN KEY (package_id) REFERENCES packages(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- order_item_varieties: which kakanin (1-3) go in each tray
-- and how many pieces of each. The API must check that the
-- pieces add up to packages.pieces and max 3 rows per item.
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_item_varieties (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_item_id INT UNSIGNED NOT NULL,
  product_id    INT UNSIGNED NOT NULL,
  pieces        INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_item_product (order_item_id, product_id),
  KEY idx_oiv_product (product_id),
  CONSTRAINT fk_oiv_item FOREIGN KEY (order_item_id) REFERENCES order_items(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_oiv_product FOREIGN KEY (product_id) REFERENCES products(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- settings: key/value store (contact details, payment info,
-- owner email, seasonal toggle, etc.)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  setting_key   VARCHAR(100) NOT NULL,
  setting_value TEXT NULL,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- audit_log: tamper-evident audit trail for non-repudiation
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
    id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    actor_id   INT UNSIGNED NULL,
    action     VARCHAR(40)  NOT NULL,
    entity     VARCHAR(40)  NOT NULL,
    entity_id  INT UNSIGNED NULL,
    detail     VARCHAR(500) NULL,
    ip         VARCHAR(45)  NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    prev_hash  CHAR(64) NULL,
    row_hash   CHAR(64) NULL,
    INDEX idx_audit_entity (entity, entity_id),
    INDEX idx_audit_actor (actor_id),
    INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- rate_limits: generic rate limiting buckets for DoS protection
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS rate_limits (
    bucket     VARCHAR(80) NOT NULL,
    rl_key     VARCHAR(80) NOT NULL,
    hits       INT UNSIGNED NOT NULL DEFAULT 0,
    window_start DATETIME NOT NULL,
    PRIMARY KEY (bucket, rl_key),
    INDEX idx_rate_limits_window (window_start)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- login_attempts: records failed login attempts for rate limiting
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_attempts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    phone VARCHAR(20) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_login_attempts_phone (phone),
    INDEX idx_login_attempts_ip (ip)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- email_verifications: store token hashes for email verification
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS email_verifications (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_email_verifications_user (user_id),
    KEY idx_email_verifications_token (token_hash),
    KEY idx_email_verifications_expires (expires_at),
    CONSTRAINT fk_email_verifications_user FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
