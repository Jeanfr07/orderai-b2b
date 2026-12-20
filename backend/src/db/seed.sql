-- =============================================================================
-- OrderAI B2B · Datos de demo 100 % FICTICIOS
-- 4 categorías · 24 productos (6 bajo stock mínimo) · 6 clientes del sur del Perú
-- 12 registros históricos (cotizaciones y pedidos) + Kardex coherente.
-- Las fechas son relativas a now() para que el dashboard siempre tenga datos.
-- =============================================================================

BEGIN;

TRUNCATE inventory_movements, order_items, orders, customers, products, categories RESTART IDENTITY CASCADE;

INSERT INTO categories (name) VALUES
  ('Corte y Desbaste'),
  ('Herramientas Eléctricas'),
  ('Seguridad Industrial'),
  ('Fijación');

-- stock = saldo ACTUAL (después de las ventas históricas de abajo)
INSERT INTO products (sku, name, category_id, unit, unit_price, stock, min_stock) VALUES
  ('CD-001', 'Disco de corte metal 4½" x 1 mm',            1, 'und',   3.90,  850,  200),
  ('CD-002', 'Disco de corte metal 7" x 1.6 mm',           1, 'und',   7.50,  420,  150),
  ('CD-003', 'Disco de desbaste 4½" x 6 mm',               1, 'und',   6.80,  120,  150),
  ('CD-004', 'Disco flap grano 80 de 4½"',                 1, 'und',   8.90,  260,  100),
  ('CD-005', 'Disco diamantado segmentado 9"',             1, 'und',  89.00,   18,   10),
  ('CD-006', 'Escobilla circular trenzada 4½"',            1, 'und',  24.50,    6,   20),
  ('HE-001', 'Amoladora angular 4½" 900 W',                2, 'und', 289.00,   24,    8),
  ('HE-002', 'Amoladora angular 7" 2200 W',                2, 'und', 549.00,    9,    5),
  ('HE-003', 'Taladro percutor 13 mm 750 W',               2, 'und', 329.00,   15,    6),
  ('HE-004', 'Rotomartillo SDS Plus 800 W',                2, 'und', 699.00,    3,    4),
  ('HE-005', 'Atornillador inalámbrico 20 V con 2 baterías', 2, 'und', 459.00,   11,    5),
  ('HE-006', 'Sierra circular 7¼" 1400 W',                 2, 'und', 489.00,    7,    4),
  ('SI-001', 'Guantes de cuero reforzado (par)',           3, 'par',  12.90,  640,  200),
  ('SI-002', 'Casco de seguridad tipo I con ratchet',      3, 'und',  32.00,   85,   60),
  ('SI-003', 'Lentes de seguridad claros antiempañantes',  3, 'und',   7.50,   40,  120),
  ('SI-004', 'Respirador media cara con filtros P100',     3, 'und', 119.00,   22,   25),
  ('SI-005', 'Botín de seguridad punta de acero',          3, 'par', 179.00,   48,   20),
  ('SI-006', 'Arnés de cuerpo completo 4 anillos',         3, 'und', 259.00,   14,    8),
  ('FJ-001', 'Perno hexagonal ½" x 2" grado 5',            4, 'und',   0.85, 5200, 1000),
  ('FJ-002', 'Tuerca hexagonal ½" grado 5',                4, 'und',   0.25, 6100, 1000),
  ('FJ-003', 'Anclaje expansivo 3/8" x 3"',                4, 'und',   1.90,  380,  500),
  ('FJ-004', 'Tornillo autoperforante 12 x 1" (ciento)',   4, 'cto',  14.50,   95,   40),
  ('FJ-005', 'Varilla roscada ½" x 1 m',                   4, 'und',   8.20,  210,   80),
  ('FJ-006', 'Remache pop 3/16" (ciento)',                 4, 'cto',  11.00,   60,   30);

-- RUCs ficticios con dígito verificador válido (módulo 11). Dominios .example (RFC 2606).
INSERT INTO customers (company_name, ruc, contact_name, phone, email, city) VALUES
  ('Minera Cerro Ficticio S.A.C.',             '20456123784', 'Rosa Quispe',     '51900000101', 'compras@cerroficticio.example',  'Arequipa'),
  ('Constructora Misti Demo S.A.C.',           '20601234565', 'Luis Mamani',     '51900000102', 'logistica@mistidemo.example',    'Arequipa'),
  ('Metalmecánica Chili Demo E.I.R.L.',        '20498765433', 'Carla Huamán',    '51900000103', 'carla@chilidemo.example',        'Arequipa'),
  ('Agroindustrias Majes Ficticia S.A.',       '20554433228', 'Jorge Condori',   '51900000104', 'almacen@majesficticia.example',  'Majes'),
  ('Servicios Mineros Moquegua Demo S.A.C.',   '20609871238', 'Patricia Flores', '51900000105', 'compras@smmdemo.example',        'Moquegua'),
  ('Ferretería Industrial Tacna Ficticia S.R.L.', '20102938471', 'Miguel Ccama',  '51900000106', 'ventas@tacnaficticia.example',   'Tacna');

-- 12 registros históricos. Totales en 0 y recalculados abajo desde order_items.
INSERT INTO orders (code, quote_code, customer_id, status, source, subtotal, igv, total, expires_at, created_at, updated_at) VALUES
  ('PED-2026-001', 'COT-2026-001', 1, 'shipped',   'web',          0, 0, 0, NULL,                       now() - interval '40 days', now() - interval '38 days'),
  ('PED-2026-002', NULL,           2, 'shipped',   'ai_assistant', 0, 0, 0, NULL,                       now() - interval '33 days', now() - interval '31 days'),
  ('PED-2026-003', 'COT-2026-002', 5, 'confirmed', 'whatsapp_sim', 0, 0, 0, NULL,                       now() - interval '20 days', now() - interval '20 days'),
  ('PED-2026-004', NULL,           3, 'shipped',   'web',          0, 0, 0, NULL,                       now() - interval '15 days', now() - interval '13 days'),
  ('PED-2026-005', NULL,           6, 'cancelled', 'web',          0, 0, 0, NULL,                       now() - interval '12 days', now() - interval '11 days'),
  ('PED-2026-006', 'COT-2026-004', 4, 'confirmed', 'ai_assistant', 0, 0, 0, NULL,                       now() - interval '6 days',  now() - interval '6 days'),
  ('PED-2026-007', NULL,           1, 'confirmed', 'web',          0, 0, 0, NULL,                       now() - interval '3 days',  now() - interval '3 days'),
  ('PED-2026-008', NULL,           6, 'pending',   'whatsapp_sim', 0, 0, 0, NULL,                       now() - interval '1 day',   now() - interval '1 day'),
  ('COT-2026-003', NULL,           2, 'quote',     'web',          0, 0, 0, now() - interval '2 days',  now() - interval '17 days', now() - interval '17 days'),
  ('COT-2026-005', NULL,           5, 'quote',     'ai_assistant', 0, 0, 0, now() + interval '11 days', now() - interval '4 days',  now() - interval '4 days'),
  ('COT-2026-006', NULL,           3, 'quote',     'whatsapp_sim', 0, 0, 0, now() + interval '13 days', now() - interval '2 days',  now() - interval '2 days'),
  ('COT-2026-007', NULL,           4, 'quote',     'web',          0, 0, 0, now() + interval '15 days', now() - interval '5 hours', now() - interval '5 hours');

-- Ítems: (código de pedido, SKU, cantidad). El precio se congela desde products.
INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, v.qty, p.unit_price
FROM (VALUES
  ('PED-2026-001', 'CD-001', 200), ('PED-2026-001', 'SI-001', 100), ('PED-2026-001', 'HE-001', 4),
  ('PED-2026-002', 'FJ-001', 1500), ('PED-2026-002', 'FJ-002', 1500), ('PED-2026-002', 'FJ-003', 400),
  ('PED-2026-003', 'SI-004', 12), ('PED-2026-003', 'SI-003', 60), ('PED-2026-003', 'SI-002', 25),
  ('PED-2026-004', 'CD-003', 80), ('PED-2026-004', 'CD-004', 60), ('PED-2026-004', 'CD-006', 20),
  ('PED-2026-005', 'HE-003', 2), ('PED-2026-005', 'SI-005', 6),
  ('PED-2026-006', 'HE-004', 3), ('PED-2026-006', 'SI-006', 4), ('PED-2026-006', 'FJ-005', 40),
  ('PED-2026-007', 'CD-002', 120), ('PED-2026-007', 'HE-002', 2), ('PED-2026-007', 'SI-001', 60),
  ('PED-2026-008', 'FJ-004', 20), ('PED-2026-008', 'FJ-006', 10),
  ('COT-2026-003', 'HE-005', 3), ('COT-2026-003', 'HE-006', 2),
  ('COT-2026-005', 'CD-005', 6), ('COT-2026-005', 'SI-005', 15), ('COT-2026-005', 'SI-002', 30),
  ('COT-2026-006', 'CD-001', 300), ('COT-2026-006', 'CD-003', 100),
  ('COT-2026-007', 'HE-001', 5), ('COT-2026-007', 'SI-001', 50), ('COT-2026-007', 'FJ-003', 200)
) AS v(code, sku, qty)
JOIN orders o ON o.code = v.code
JOIN products p ON p.sku = v.sku;

-- Totales calculados igual que en el servidor: subtotal por línea redondeado, IGV 18 %.
UPDATE orders o
SET subtotal = t.subtotal,
    igv      = round(t.subtotal * 0.18, 2),
    total    = t.subtotal + round(t.subtotal * 0.18, 2)
FROM (
  SELECT order_id, sum(round(quantity * unit_price, 2)) AS subtotal
  FROM order_items GROUP BY order_id
) t
WHERE t.order_id = o.id;

-- ---------------------------------------------------------------------------
-- Kardex coherente con el stock actual:
--   1) Inventario inicial (IN) = stock actual + unidades vendidas (confirmed/shipped)
--   2) Salida (OUT) por cada ítem de pedido confirmado, enviado o cancelado
--   3) Devolución (IN) del pedido cancelado
-- ---------------------------------------------------------------------------
INSERT INTO inventory_movements (product_id, order_id, movement_type, quantity, balance_after, reason, created_at)
SELECT p.id, NULL, 'IN', p.stock + COALESCE(s.sold, 0), 0, 'Inventario inicial', now() - interval '60 days'
FROM products p
LEFT JOIN (
  SELECT oi.product_id, sum(oi.quantity) AS sold
  FROM order_items oi JOIN orders o ON o.id = oi.order_id
  WHERE o.status IN ('confirmed', 'shipped')
  GROUP BY oi.product_id
) s ON s.product_id = p.id;

INSERT INTO inventory_movements (product_id, order_id, movement_type, quantity, balance_after, reason, created_at)
SELECT oi.product_id, o.id, 'OUT', -oi.quantity, 0, 'Salida por pedido ' || o.code, o.created_at
FROM order_items oi JOIN orders o ON o.id = oi.order_id
WHERE o.status IN ('confirmed', 'shipped', 'cancelled');

INSERT INTO inventory_movements (product_id, order_id, movement_type, quantity, balance_after, reason, created_at)
SELECT oi.product_id, o.id, 'IN', oi.quantity, 0, 'Devolución por anulación de ' || o.code, o.updated_at
FROM order_items oi JOIN orders o ON o.id = oi.order_id
WHERE o.status = 'cancelled';

-- Saldo acumulado por producto en orden cronológico
UPDATE inventory_movements m
SET balance_after = b.balance
FROM (
  SELECT id, sum(quantity) OVER (PARTITION BY product_id ORDER BY created_at, id) AS balance
  FROM inventory_movements
) b
WHERE b.id = m.id;

COMMIT;
