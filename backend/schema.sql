PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'kasir',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS menus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK (harga >= 0),
  kategori TEXT NOT NULL DEFAULT 'Minuman',
  foto_url TEXT,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  items_json TEXT NOT NULL,
  total INTEGER NOT NULL CHECK (total >= 0),
  bayar INTEGER NOT NULL CHECK (bayar >= 0),
  kembalian INTEGER NOT NULL CHECK (kembalian >= 0),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_menus_aktif ON menus (aktif, id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
