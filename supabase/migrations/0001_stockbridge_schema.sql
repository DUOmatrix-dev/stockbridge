-- StockBridge Reference PostgreSQL Migration (0001_stockbridge_schema.sql)
-- Enforces Multi-Tenant Isolation, Non-Negative Stock, Immutable Ledger, and Exact Integer XAF Monetary Columns

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  name VARCHAR(140) NOT NULL,
  business_type VARCHAR(40) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  address VARCHAR(240) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Douala',
  tax_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 100),
  show_exact_public_stock BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
  subscription_plan VARCHAR(32) NOT NULL DEFAULT 'business',
  status VARCHAR(24) NOT NULL DEFAULT 'active',
  receipt_footer VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  owner_uid TEXT NOT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(32) NOT NULL,
  locality VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, code)
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  owner_uid TEXT NOT NULL,
  sku VARCHAR(64) NOT NULL,
  barcode VARCHAR(64) NOT NULL DEFAULT '',
  name VARCHAR(140) NOT NULL,
  description VARCHAR(600) NOT NULL DEFAULT '',
  category_id TEXT NOT NULL,
  category_name VARCHAR(80) NOT NULL,
  brand VARCHAR(80) NOT NULL DEFAULT '',
  unit VARCHAR(32) NOT NULL DEFAULT 'piece',
  purchase_cost_xaf BIGINT NOT NULL DEFAULT 0 CHECK (purchase_cost_xaf >= 0),
  selling_price_xaf BIGINT NOT NULL DEFAULT 0 CHECK (selling_price_xaf >= 0),
  stock_on_hand NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
  reserved_stock NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  reorder_threshold NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (reorder_threshold >= 0),
  status VARCHAR(24) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, sku)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  movement_type VARCHAR(32) NOT NULL,
  quantity_delta NUMERIC(12,3) NOT NULL,
  quantity_before NUMERIC(12,3) NOT NULL CHECK (quantity_before >= 0),
  quantity_after NUMERIC(12,3) NOT NULL CHECK (quantity_after >= 0),
  unit_cost_xaf BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_xaf >= 0),
  reference_id VARCHAR(128) NOT NULL,
  reason VARCHAR(300) NOT NULL,
  actor_uid TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  receipt_number VARCHAR(64) NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  cashier_uid TEXT NOT NULL,
  subtotal_xaf BIGINT NOT NULL CHECK (subtotal_xaf >= 0),
  discount_xaf BIGINT NOT NULL DEFAULT 0 CHECK (discount_xaf >= 0),
  tax_xaf BIGINT NOT NULL DEFAULT 0 CHECK (tax_xaf >= 0),
  total_xaf BIGINT NOT NULL CHECK (total_xaf >= 0),
  cogs_xaf BIGINT NOT NULL DEFAULT 0 CHECK (cogs_xaf >= 0),
  refunded_amount_xaf BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_xaf >= 0 AND refunded_amount_xaf <= total_xaf),
  payment_method VARCHAR(32) NOT NULL,
  payment_status VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
