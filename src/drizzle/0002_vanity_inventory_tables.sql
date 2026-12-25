DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  shade TEXT NOT NULL DEFAULT '',
  shade_color TEXT NOT NULL DEFAULT '#b5654d',
  status TEXT NOT NULL DEFAULT 'unopened',
  quantity INTEGER NOT NULL DEFAULT 1,
  price_cents INTEGER,
  purchase_date TEXT,
  opened_date TEXT,
  expiry_date TEXT,
  pao_months INTEGER,
  location TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 0,
  repurchase TEXT NOT NULL DEFAULT '',
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_used_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE motd_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  occasion TEXT NOT NULL DEFAULT '日常',
  rating INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE motd_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  motd_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE wishlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  shade TEXT NOT NULL DEFAULT '',
  shade_color TEXT NOT NULL DEFAULT '#b5654d',
  price_cents INTEGER,
  priority TEXT NOT NULL DEFAULT 'mid',
  reason TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
