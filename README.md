# OrderAI B2B

[![CI](https://github.com/Jeanfr07/orderai-b2b/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeanfr07/orderai-b2b/actions/workflows/ci.yml)
![Node 26 LTS](https://img.shields.io/badge/node-26%20LTS-339933?logo=node.js&logoColor=white)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)

**Mini ERP B2B con agente de IA** para distribuidoras industriales del sur del Perú: catálogo en soles, cotizaciones con IGV calculado en el servidor, pedidos con descuento de stock atómico, Kardex auditable y un asistente Gemini que cotiza por la web o por WhatsApp.

**🔗 Demo en vivo:** https://TU_APP.vercel.app · **API:** https://TU_API.onrender.com/api/health

> ⏳ El backend gratuito en Render se suspende tras 15 min inactivo; **la primera carga puede tardar ~60 s** (la app muestra un aviso mientras despierta).
> Todos los clientes, RUCs, correos y pedidos son **100 % ficticios**.

| Catálogo B2B | Dashboard y pedidos |
| --- | --- |
| ![Catálogo](docs/screenshots/catalog.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| **Cotización generada por IA** | **Simulador de WhatsApp** |
| ![Asistente IA](docs/screenshots/ai-quote.png) | ![WhatsApp](docs/screenshots/whatsapp-sim.png) |
| **Cotización imprimible (PDF)** | **Kardex por producto** |
| ![Cotización](docs/screenshots/print.png) | ![Kardex](docs/screenshots/kardex.png) |

<!-- Opcional: añade docs/screenshots/demo.gif (20–30 s) siguiendo docs/DEMO.md -->

## Qué hace

- **Catálogo B2B** con búsqueda, filtro por rubro y badges de stock crítico.
- **Carrito → cotización o pedido.** El cliente solo envía `productId` y cantidad; el servidor pone precios, subtotal, IGV 18 % y total.
- **Cotizaciones con código único** (`COT-2026-001`), vencimiento a 15 días, vista imprimible A4 (`window.print()` → PDF) y envío por **WhatsApp con enlace `wa.me` real**.
- **Cotización → pedido** en un clic: valida stock en la misma transacción y cambia a `PED-2026-001` conservando el COT de origen.
- **Kardex** (`inventory_movements`): cada salida, devolución, entrada o ajuste queda registrado con su saldo.
- **Asistente IA** (Gemini con function calling): consulta stock, KPIs y estados de pedido, y crea cotizaciones que aparecen como tarjeta con **Cargar al carrito · Convertir a pedido · Enviar por WhatsApp**, más un acordeón "Ver qué consultó el agente".
- **Webhook de WhatsApp simulado** (`POST /api/webhooks/whatsapp`) + simulador en pantalla que reutiliza el mismo agente.
- **Dashboard**: ventas del mes, cotizaciones abiertas, SKUs críticos, ventas por canal (web / IA / WhatsApp) y top 5 productos.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario B2B] --> FE["React + Vite + Tailwind v4<br/>Vercel"]
    WA["Mensaje WhatsApp<br/>(simulado)"] --> WH
    FE -- "REST /api" --> BE["Express 5 + TypeScript + Zod<br/>Render"]
    subgraph BE_["Backend"]
      BE --> OS["orderService<br/>transacción + Kardex"]
      BE --> AG["aiAgent<br/>4 herramientas tipadas"]
      WH["/api/webhooks/whatsapp"] --> AG
      AG --> OS
    end
    OS -- "SQL parametrizado" --> DB[("PostgreSQL<br/>Neon")]
    AG -- "Interactions API" --> GM["Gemini API<br/>gemini-3.5-flash-lite"]
    FE -. "wa.me/?text=" .-> WAPP[WhatsApp]
```

## Decisiones técnicas clave

1. **Transacción SQL atómica + Kardex.** Crear o confirmar un pedido ocurre en un solo `BEGIN … COMMIT`: precios leídos de `products`, `UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING stock` (si no devuelve filas → `ROLLBACK` y **409** indicando el SKU), inserción en `orders`/`order_items` y salida `OUT` en `inventory_movements`. Probado con 6 pedidos simultáneos sobre 3 unidades: entra 1, se rechazan 5, nunca hay stock negativo.
2. **Precios e IGV recalculados en el servidor.** Zod descarta cualquier `unitPrice` del frontend; los montos se calculan en céntimos enteros (sin errores de coma flotante) e IGV 18 % redondeado a 2 decimales.
3. **Function calling en vez de SQL generado por el LLM.** El modelo solo puede invocar `search_products`, `get_business_summary`, `get_order_status` y `create_quote_draft`; sus argumentos se validan con Zod y nunca escribe SQL (sin riesgo de inyección). Si un ítem no alcanza stock, no crea nada y pide confirmación.
4. **Adaptador de WhatsApp desacoplado.** El webhook normaliza el payload (formato simple o el de WhatsApp Cloud API), identifica al cliente por teléfono y llama al mismo `aiAgent`. Pasar a Meta Business API real solo cambia el adaptador, no el agente.

Además: `helmet`, CORS restringido a tu dominio, `express-rate-limit` (20 req/min en el agente para cuidar la cuota gratuita), validación Zod de body, query y variables de entorno (el servidor no arranca si falta `DATABASE_URL` o `GEMINI_API_KEY`) y un manejador global de errores que nunca expone detalles internos.

## Stack

| Capa | Herramientas |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), React Router 7, TanStack Query, Lucide, Recharts |
| Backend | Express 5, TypeScript `strict`, Zod 4, `pg`, helmet, cors, express-rate-limit, tsx |
| Base de datos | PostgreSQL (Neon) · `schema.sql` + `seed.sql` versionados |
| IA | `@google/genai` (Interactions API) · `gemini-3.5-flash-lite` (o `gemini-3.8-flash`) |
| Calidad | Vitest + Supertest (41 pruebas), GitHub Actions, Conventional Commits |

## Ejecutar en local (5 pasos)

Requisitos: **Node.js 26 LTS** (24 LTS también sirve) y una base PostgreSQL (Neon gratis o local).

```bash
# 1. Clonar e instalar
git clone https://github.com/Jeanfr07/orderai-b2b.git && cd orderai-b2b
(cd backend && npm install) && (cd frontend && npm install)

# 2. Configurar variables (completa DATABASE_URL y GEMINI_API_KEY)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 3. Crear tablas y datos de demo
cd backend && npm run db:reset

# 4. Levantar la API (http://localhost:4000)
npm run dev

# 5. En otra terminal, levantar el frontend (http://localhost:5173)
cd frontend && npm run dev
```

Pruebas: `cd backend && npm test` (unitarias, sin base de datos ni Gemini). Para incluir las de integración: `TEST_DATABASE_URL=postgresql://… npm test` contra una base **desechable** (se recrea en cada corrida).

## Documentación

- [docs/API.md](docs/API.md): endpoints con ejemplos `curl`.
- [docs/DEPLOY.md](docs/DEPLOY.md): despliegue gratuito Neon → Render → Vercel paso a paso.
- [docs/DEMO.md](docs/DEMO.md): guion de 90 segundos para presentarlo.

## Estructura

```
orderai-b2b/
├── .github/workflows/ci.yml   typecheck + tests + build en push/PR
├── backend/
│   ├── src/
│   │   ├── config/env.ts      validación Zod del entorno
│   │   ├── db/                pool.ts, schema.sql, seed.sql, reset.ts
│   │   ├── middleware/        errorHandler.ts, rateLimit.ts
│   │   ├── routes/            products, customers, orders, inventory, dashboard, ai, webhooks, admin
│   │   ├── services/          orderService, inventoryService, aiAgent, aiTools, whatsappFormatter…
│   │   ├── app.ts             app de Express exportada (para Supertest)
│   │   └── server.ts          arranque y apagado ordenado
│   └── tests/                 pricing, orders, whatsapp, aiAgent, health, env, integration
├── frontend/
│   ├── src/api/               cliente tipado + hooks de TanStack Query
│   ├── src/components/        Catalog, CartDrawer, AiAssistant, QuoteCard, PrintQuote, WhatsAppModal…
│   ├── src/pages/             CatalogPage, DashboardPage, KardexPage, QuotePrintPage
│   └── vercel.json            rewrite SPA para React Router
├── docs/                      API.md, DEPLOY.md, DEMO.md, screenshots/
└── render.yaml                blueprint opcional de Render
```

## Privacidad de datos

En el plan gratuito de Gemini API, Google puede usar los prompts para mejorar sus productos. Por eso el proyecto usa **solo datos ficticios** (dominios `.example`, RUCs inventados con dígito verificador válido y teléfonos `519000001xx`).
