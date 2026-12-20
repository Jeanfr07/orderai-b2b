# API REST · OrderAI B2B

Base URL local: `http://localhost:4000` · producción: `https://TU_API.onrender.com`

- Todas las respuestas exitosas tienen la forma `{ "data": ... }` (excepto `/api/health`).
- Los errores tienen la forma `{ "error": { "code", "message", "details?" } }` y nunca incluyen stack traces.
- Montos en soles (PEN). Los precios de catálogo **no** incluyen IGV; pedidos y cotizaciones guardan `subtotal`, `igv` (18 %) y `total`.

```bash
API=http://localhost:4000
```

## Códigos de error frecuentes

| HTTP | `code` | Cuándo |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Body, params o query no cumplen el esquema Zod (`details` lista campo y mensaje) |
| 400 | `INVALID_JSON` | Cuerpo que no es JSON válido |
| 404 | `NOT_FOUND` | Recurso o ruta inexistente |
| 409 | `INSUFFICIENT_STOCK` | Algún SKU no alcanza. `details.shortages[]` trae `sku`, `requested` y `available` |
| 409 | `INVALID_TRANSITION` / `INVALID_STATUS` | Cambio de estado no permitido |
| 409 | `QUOTE_EXPIRED` | Se intentó convertir una cotización vencida |
| 422 | `INVALID_CUSTOMER` / `INVALID_PRODUCT` | Referencias inexistentes o inactivas |
| 429 | `RATE_LIMITED` / `AI_QUOTA` | Límite de la API o cuota gratuita de Gemini |
| 503 | `AI_UNAVAILABLE` / `AI_REJECTED` | Gemini no responde o rechazó la clave/modelo |

## Salud

### `GET /api/health`
Estado de la API y ping a PostgreSQL (`SELECT 1`). Devuelve 503 si la base no responde.

```bash
curl $API/api/health
# {"status":"ok","db":"up","dbLatencyMs":18,"model":"gemini-3.5-flash-lite","uptimeSeconds":42,...}
```

## Catálogo

### `GET /api/products?search=&category=&lowStock=`
| Query | Tipo | Descripción |
| --- | --- | --- |
| `search` | texto (≤ 80) | Coincidencia en nombre, SKU o categoría |
| `category` | entero | `id` de categoría |
| `lowStock` | `true`/`false` | Solo productos con `stock <= min_stock` |

```bash
curl "$API/api/products?search=disco&lowStock=true"
```

### `GET /api/products/:id` · `GET /api/categories`

### `POST /api/products`
Alta rápida. Si trae `stock > 0` registra un `IN` "Stock inicial" en el Kardex.

```bash
curl -X POST $API/api/products -H 'Content-Type: application/json' -d '{
  "sku": "CD-007", "name": "Disco de corte inox 4½\" x 1 mm", "categoryId": 1,
  "unit": "und", "unitPrice": 4.6, "stock": 300, "minStock": 100
}'
```

### `PATCH /api/products/:id/stock`
Ajuste manual atómico. `IN` suma unidades (cantidad > 0); `ADJUSTMENT` aplica un delta con signo y nunca deja stock negativo.

```bash
curl -X PATCH $API/api/products/3/stock -H 'Content-Type: application/json' \
  -d '{"type":"IN","quantity":100,"reason":"Compra a proveedor F001-2345"}'
curl -X PATCH $API/api/products/3/stock -H 'Content-Type: application/json' \
  -d '{"type":"ADJUSTMENT","quantity":-2,"reason":"Merma por inventario físico"}'
```

## Clientes

### `GET /api/customers?search=`

### `POST /api/customers`
Valida RUC de 11 dígitos con dígito verificador (módulo 11) y teléfono `51XXXXXXXXX`.

```bash
curl -X POST $API/api/customers -H 'Content-Type: application/json' -d '{
  "companyName": "Textiles Yura Demo S.A.C.", "ruc": "20604455660",
  "contactName": "Ana Torres", "phone": "51900000107", "city": "Arequipa"
}'
```

## Pedidos y cotizaciones

Estados: `quote` → (`/convert`) → `confirmed` → `shipped`. También `pending` → `confirmed`, y anulación (`cancelled`) desde `quote`, `pending` o `confirmed`. Anular un `confirmed` devuelve el stock con un `IN` en el Kardex.

### `GET /api/orders?status=&customerId=&limit=`
### `GET /api/orders/:id`
Detalle con cliente, ítems (precio congelado) y `links`:

```json
"links": {
  "print": "/cotizaciones/12/imprimir",
  "whatsapp": "https://wa.me/?text=Hola%20Rosa%2C...",
  "whatsappText": "Hola Rosa, te comparto la cotización de *OrderAI B2B*: ..."
}
```

### `POST /api/orders`
| Campo | Tipo | Notas |
| --- | --- | --- |
| `customerId` | entero | Obligatorio |
| `status` | `quote` \| `pending` \| `confirmed` | Por defecto `quote` (no toca stock). `confirmed` descuenta stock en transacción |
| `source` | `web` \| `ai_assistant` \| `whatsapp_sim` | Por defecto `web` |
| `items[]` | `{ productId, quantity }` | 1–50 ítems; cantidades enteras > 0. Cualquier `unitPrice` enviado se ignora |
| `notes` | texto (≤ 500) | Opcional |

```bash
# Cotización (COT-2026-NNN, vence en 15 días)
curl -X POST $API/api/orders -H 'Content-Type: application/json' \
  -d '{"customerId":1,"items":[{"productId":1,"quantity":50},{"productId":13,"quantity":20}]}'

# Pedido confirmado: 409 si algún SKU no alcanza
curl -X POST $API/api/orders -H 'Content-Type: application/json' \
  -d '{"customerId":3,"status":"confirmed","items":[{"productId":10,"quantity":10}]}'
# {"error":{"code":"INSUFFICIENT_STOCK","message":"Stock insuficiente para: HE-004 (pides 10, hay 3)",
#           "details":{"shortages":[{"productId":10,"sku":"HE-004","requested":10,"available":3,...}]}}}
```

### `POST /api/orders/:id/convert`
Convierte una cotización vigente en pedido `confirmed`, respetando el precio cotizado y validando stock en la misma transacción.

```bash
curl -X POST $API/api/orders/12/convert
```

### `PATCH /api/orders/:id/status`
```bash
curl -X PATCH $API/api/orders/7/status -H 'Content-Type: application/json' -d '{"status":"shipped"}'
curl -X PATCH $API/api/orders/7/status -H 'Content-Type: application/json' \
  -d '{"status":"cancelled","reason":"Cliente desistió"}'
```

## Kardex

### `GET /api/inventory/movements?productId=&limit=`
```bash
curl "$API/api/inventory/movements?productId=10"
# [{"movementType":"OUT","quantity":-3,"balanceAfter":3,"reason":"Salida por pedido PED-2026-006","orderCode":"PED-2026-006",...}]
```

## Dashboard

### `GET /api/dashboard/summary?days=30`
Ventas del mes (y del mes anterior), ventas y ticket promedio de la ventana, cotizaciones abiertas, pedidos pendientes, SKUs críticos, ventas por canal y top 5 productos. Solo suman pedidos `confirmed` y `shipped`.

## Agente de IA

### `POST /api/ai/chat` · 20 req/min por IP
```bash
curl -X POST $API/api/ai/chat -H 'Content-Type: application/json' \
  -d '{"message":"Cotiza 50 discos CD-001 y 20 guantes de cuero para Minera Cerro Ficticio"}'
```
Respuesta:
```json
{
  "data": {
    "reply": "Listo, generé la cotización COT-2026-008 por S/ 534.54 (incluye IGV)...",
    "quote": { "id": 13, "code": "COT-2026-008", "total": 534.54, "items": [...], "links": {...} },
    "toolCalls": [
      { "tool": "create_quote_draft", "args": { "customer_hint": "Minera Cerro Ficticio", "items": [...] }, "ok": true, "ms": 41 }
    ],
    "interactionId": "v1_...",
    "model": "gemini-3.5-flash-lite"
  }
}
```
Envía `interactionId` en el siguiente mensaje para continuar la conversación (estado guardado por la Interactions API).

Herramientas disponibles para el modelo:

| Herramienta | Qué hace |
| --- | --- |
| `search_products(query, only_low_stock)` | Busca por nombre, SKU o categoría con precio y stock real |
| `get_business_summary(days)` | KPIs del dashboard |
| `get_order_status(code_or_company)` | Estado de un `PED-…`/`COT-…` o últimos pedidos de una empresa |
| `create_quote_draft(customer_hint, items[])` | Valida stock, calcula IGV en el servidor y guarda la cotización. Si falta stock no crea nada y devuelve los faltantes |

## WhatsApp (simulado)

### `POST /api/webhooks/whatsapp` · 20 req/min por IP
Acepta un formato simple o el payload de WhatsApp Cloud API. Si el número coincide con un cliente, el agente lo usa como contexto.

```bash
# Formato simple (el que usa el simulador de la app)
curl -X POST $API/api/webhooks/whatsapp -H 'Content-Type: application/json' \
  -d '{"from":"51900000101","text":"Necesito 10 cascos con ratchet y 30 lentes de seguridad"}'

# Formato WhatsApp Cloud API
curl -X POST $API/api/webhooks/whatsapp -H 'Content-Type: application/json' -d '{
  "object":"whatsapp_business_account",
  "entry":[{"changes":[{"value":{"contacts":[{"profile":{"name":"Rosa"}}],
    "messages":[{"from":"51900000101","type":"text","text":{"body":"¿Cómo va mi pedido?"}}]}}]}]
}'
```
Respuesta: `to`, `customer`, `reply` (con *negritas* de WhatsApp), `quote`, `quoteMessage`, `whatsappUrl` (`wa.me`), `toolCalls`, `interactionId`.

### `GET /api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`
Verificación estilo Meta usando `WHATSAPP_VERIFY_TOKEN`, lista para cuando se conecte la API oficial.

## Administración de la demo

### `POST /api/admin/reset-demo` · 3 llamadas cada 10 min
Recrea esquema y datos de demo. Si `DEMO_RESET_KEY` está definida exige el header `x-demo-key`.

```bash
curl -X POST $API/api/admin/reset-demo -H "x-demo-key: $DEMO_RESET_KEY"
```
