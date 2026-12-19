-- =============================================================================
-- OrderAI B2B · Esquema PostgreSQL (mini ERP)
-- 6 tablas normalizadas: categories, products, customers, orders, order_items,
-- inventory_movements (Kardex). Montos en soles (S/) con NUMERIC(12,2).
-- Ejecutable varias veces: elimina y recrea todo (solo para entornos de demo).
-- =============================================================================

SET client_min_messages = warning;

DROP TABLE IF EXISTS inventory_movements CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TYPE IF EXISTS order_status CASCADE;
DROP TYPE IF EXISTS order_source CASCADE;
DROP TYPE IF EXISTS movement_type CASCADE;

CREATE TYPE order_status AS ENUM ('quote', 'pending', 'confirmed', 'shipped', 'cancelled');
CREATE TYPE order_source AS ENUM ('web', 'ai_assistant', 'whatsapp_sim');
CREATE TYPE movement_type AS ENUM ('IN', 'OUT', 'ADJUSTMENT');

-- Rubros del catálogo
CREATE TABLE categories (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(80) NOT NULL UNIQUE
);

-- Catálogo B2B. unit_price es el precio unitario SIN IGV.
CREATE TABLE products (
  id          SERIAL PRIMARY KEY,
  sku         VARCHAR(32)   NOT NULL UNIQUE,
  name        VARCHAR(160)  NOT NULL,
  category_id INTEGER       NOT NULL REFERENCES categories(id),
  unit        VARCHAR(16)   NOT NULL DEFAULT 'und',
  unit_price  NUMERIC(12,2) NOT NULL CHECK (unit_price > 0),
  stock       INTEGER       NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock   INTEGER       NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  image_url   TEXT,
  active      BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_low_stock ON products(stock, min_stock) WHERE active;

-- Clientes empresariales (100 % ficticios)
CREATE TABLE customers (
  id           SERIAL PRIMARY KEY,
  company_name VARCHAR(160) NOT NULL,
  ruc          CHAR(11)     NOT NULL UNIQUE CHECK (ruc ~ '^[0-9]{11}$'),
  contact_name VARCHAR(120) NOT NULL,
  phone        VARCHAR(20),
  email        VARCHAR(160),
  city         VARCHAR(80)  NOT NULL DEFAULT 'Arequipa',
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Cotizaciones y pedidos en una sola tabla. El código cambia de COT- a PED-
-- al convertir; quote_code conserva la cotización de origen.
CREATE TABLE orders (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(20)   NOT NULL UNIQUE,
  quote_code  VARCHAR(20),
  customer_id INTEGER       NOT NULL REFERENCES customers(id),
  status      order_status  NOT NULL DEFAULT 'quote',
  source      order_source  NOT NULL DEFAULT 'web',
  subtotal    NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  igv         NUMERIC(12,2) NOT NULL CHECK (igv >= 0),
  total       NUMERIC(12,2) NOT NULL CHECK (total >= 0),
  notes       TEXT,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (total = subtotal + igv)
);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_customer ON orders(customer_id);

-- Detalle: congela el precio histórico del momento de la venta
CREATE TABLE order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER       NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER       NOT NULL REFERENCES products(id),
  quantity   INTEGER       NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price > 0),
  UNIQUE (order_id, product_id)
);
CREATE INDEX idx_order_items_product ON order_items(product_id);

-- Kardex auditable. quantity con signo: IN (+), OUT (-), ADJUSTMENT (+/-).
-- balance_after guarda el saldo resultante para reconstruir el Kardex.
CREATE TABLE inventory_movements (
  id            SERIAL PRIMARY KEY,
  product_id    INTEGER       NOT NULL REFERENCES products(id),
  order_id      INTEGER       REFERENCES orders(id) ON DELETE SET NULL,
  movement_type movement_type NOT NULL,
  quantity      INTEGER       NOT NULL CHECK (quantity <> 0),
  balance_after INTEGER       NOT NULL CHECK (balance_after >= 0),
  reason        VARCHAR(200)  NOT NULL,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (
    (movement_type = 'IN'  AND quantity > 0) OR
    (movement_type = 'OUT' AND quantity < 0) OR
    (movement_type = 'ADJUSTMENT')
  )
);
CREATE INDEX idx_movements_product ON inventory_movements(product_id, created_at DESC);
CREATE INDEX idx_movements_created_at ON inventory_movements(created_at DESC);
