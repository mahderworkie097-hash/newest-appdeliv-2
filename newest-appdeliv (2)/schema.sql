-- ========================================================
-- KING MASS DELIVERY - POSTGRESQL DATABASE SCHEMA
-- For use with local PostgreSQL, VS Code, pgAdmin, or psql
-- ========================================================

-- Create database if running in admin context:
-- CREATE DATABASE king_mass_db;
-- \c king_mass_db;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pass TEXT,
  role TEXT DEFAULT 'customer' NOT NULL,
  address TEXT DEFAULT 'Bole Road, Near Edna Mall, Addis Ababa',
  phone TEXT DEFAULT '+251 911 234 567',
  balance DOUBLE PRECISION DEFAULT 120.0 NOT NULL,
  photo_url TEXT DEFAULT '',
  cart JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'customer' NOT NULL;

-- 2. Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  customer_name TEXT,
  phone TEXT DEFAULT '+251 911 234 567',
  date TEXT NOT NULL,
  time TEXT,
  items JSONB NOT NULL,
  total_usd DOUBLE PRECISION NOT NULL,
  total_birr DOUBLE PRECISION NOT NULL,
  payment_method TEXT NOT NULL,
  method_name TEXT,
  bank_name TEXT,
  account_number TEXT,
  delivery_method TEXT DEFAULT 'Motorbike 🛵',
  driver_name TEXT DEFAULT 'Abebe Bekele (አበበ በቀለ - የሞተር አሽከርካሪ)',
  delivery_address TEXT,
  delivery_time TEXT DEFAULT '25-35 mins',
  status TEXT DEFAULT 'On Its Way' NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '+251 911 234 567';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS time TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_method TEXT DEFAULT 'Motorbike 🛵';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS handled_by_email TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS handled_by_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS accepted_at TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at TEXT;

-- 3. Kitchen & Dispatch Staff / Managers Table (PostgreSQL Master Directory)
CREATE TABLE IF NOT EXISTS kitchen_dispatch (
  id SERIAL PRIMARY KEY,
  manager_email TEXT UNIQUE NOT NULL,
  manager_name TEXT NOT NULL,
  branch TEXT DEFAULT 'Bole Main Kitchen' NOT NULL,
  responsibility TEXT DEFAULT 'Kitchen & Dispatch Manager (Prepare & Handover)' NOT NULL,
  phone TEXT DEFAULT '',
  status TEXT DEFAULT 'Active' NOT NULL,
  last_login_at TEXT DEFAULT '',
  last_active_at TEXT DEFAULT '',
  total_accepted_orders INTEGER DEFAULT 0 NOT NULL,
  total_delivered_orders INTEGER DEFAULT 0 NOT NULL,
  total_birr_earned DOUBLE PRECISION DEFAULT 0 NOT NULL,
  handled_orders JSONB DEFAULT '[]'::jsonb NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Kitchen & Dispatch Daily Shift Activity Logs Table
CREATE TABLE IF NOT EXISTS kitchen_activity_logs (
  id SERIAL PRIMARY KEY,
  manager_email TEXT NOT NULL,
  manager_name TEXT NOT NULL,
  branch TEXT,
  work_date TEXT NOT NULL,
  login_time TEXT NOT NULL,
  last_active_at TEXT NOT NULL,
  accepted_orders_count INTEGER DEFAULT 0 NOT NULL,
  delivered_orders_count INTEGER DEFAULT 0 NOT NULL,
  total_birr_earned DOUBLE PRECISION DEFAULT 0 NOT NULL,
  handled_orders JSONB DEFAULT '[]'::jsonb NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Saved Payment Methods Table
CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  type TEXT NOT NULL,
  balance DOUBLE PRECISION DEFAULT 1000.0 NOT NULL,
  bank_id TEXT,
  bank_name TEXT,
  account_number TEXT,
  card_type TEXT,
  cardholder_name TEXT,
  card_number TEXT,
  is_default BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Chat Messages Table
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  order_id TEXT,
  email TEXT NOT NULL,
  sender TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. App Feedback Table
CREATE TABLE IF NOT EXISTS app_feedback (
  id SERIAL PRIMARY KEY,
  email TEXT,
  rating INTEGER NOT NULL,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
CREATE INDEX IF NOT EXISTS idx_orders_handled_by ON orders(handled_by_email);
CREATE INDEX IF NOT EXISTS idx_kitchen_dispatch_email ON kitchen_dispatch(manager_email);
CREATE INDEX IF NOT EXISTS idx_kitchen_activity_email ON kitchen_activity_logs(manager_email);
CREATE INDEX IF NOT EXISTS idx_payment_methods_email ON payment_methods(email);
CREATE INDEX IF NOT EXISTS idx_chat_messages_email ON chat_messages(email);

-- Seed Initial Demo Users
INSERT INTO users (email, name, pass, role, address, phone, balance, photo_url)
VALUES 
  ('seblemamush93@gmail.com', 'Seble Mamush', '111111', 'customer', 'Bole Road, Near Edna Mall, Addis Ababa', '+251 911 234 567', 120.0, 'https://images.unsplash.com/photo-1541518763669-27fef04b14ea?auto=format&fit=crop&w=150&q=80'),
  ('abebe.bikila@gmail.com', 'Abebe Bikila', '123456', 'customer', 'Meskel Square, Addis Ababa', '+251 911 987 654', 14.25, 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'),
  ('kitchen@kingmass.et', 'King Mass Kitchen & Dispatch', '123456', 'kitchen', 'Main Kitchen, Bole Road, Addis Ababa', '+251 911 000 999', 0.0, '')
ON CONFLICT (email) DO NOTHING;

-- Seed Initial Kitchen & Dispatch Record
INSERT INTO kitchen_dispatch (manager_email, manager_name, branch, responsibility, phone, status)
VALUES
  ('kitchen@kingmass.et', 'King Mass Kitchen & Dispatch', 'Bole Main Kitchen', 'Kitchen & Dispatch Manager (Prepare & Handover)', '+251 911 000 999', 'Active')
ON CONFLICT (manager_email) DO NOTHING;

-- Seed Default Payment Methods for Seble Mamush
INSERT INTO payment_methods (id, email, type, balance, bank_id, bank_name, account_number, is_default)
VALUES 
  ('method-dashen-default', 'seblemamush93@gmail.com', 'bank', 1000.0, 'dashen', 'Dashen Bank (ዳሸን ባንክ)', '•••• •••• •••• 6533', true),
  ('method-cbe-default', 'seblemamush93@gmail.com', 'bank', 500.0, 'cbe', 'Commercial Bank of Ethiopia (CBE)', '•••• •••• •••• 1024', false)
ON CONFLICT (id) DO NOTHING;
