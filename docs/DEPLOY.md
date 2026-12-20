# Despliegue gratuito: Neon → Render → Vercel

Orden recomendado: primero la base de datos, luego la API (necesita `DATABASE_URL`) y al final el frontend (necesita la URL de la API). Ninguna de las tres cuentas pide tarjeta.

## 0. Antes de empezar

- Repositorio en GitHub con este código (rama `main`).
- Clave de Gemini: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → *Create API key*. Si la primera llamada da 401/403 recién creada, espera ~1 minuto a que se active.
- Recuerda: en el plan gratuito, Google puede usar los prompts para mejorar sus productos. Usa solo datos ficticios.

## 1. Neon (PostgreSQL)

1. Crea un proyecto en [neon.tech](https://neon.tech) (región cercana a tu Render, p. ej. `AWS us-east-2` o `us-east-1`).
2. En **Connect**, copia la cadena de conexión **pooled** (host con `-pooler`). Debe terminar en `?sslmode=require`.
3. Carga el esquema y los datos de demo desde tu máquina:
   ```bash
   cd backend
   DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" GEMINI_API_KEY=x-temporal-123 npm run db:reset
   ```
   (También puedes pegar `src/db/schema.sql` y luego `src/db/seed.sql` en el *SQL Editor* de Neon.)

> Neon suspende el cómputo tras 5 min sin uso y despierta en la siguiente consulta; el pool espera hasta 15 s por la conexión, así que no verás errores, solo una primera respuesta algo más lenta.

## 2. Render (API Express)

Opción A, Blueprint: **New + → Blueprint**, elige el repo y Render lee `render.yaml`. Completa las variables marcadas como secretas.

Opción B, manual: **New + → Web Service** y conecta el repo:

| Campo | Valor |
| --- | --- |
| Root Directory | `backend` |
| Runtime | Node |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Instance Type | Free |
| Health Check Path | `/api/health` |

Variables de entorno:

| Variable | Valor |
| --- | --- |
| `NODE_VERSION` | `26` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Cadena pooled de Neon |
| `GEMINI_API_KEY` | Tu clave de AI Studio |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` (o `gemini-3.8-flash`) |
| `CORS_ORIGIN` | De momento `http://localhost:5173`; en el paso 4 añadirás la URL de Vercel |
| `DEMO_RESET_KEY` | Déjala vacía para que el botón "Restaurar datos demo" funcione (sigue limitado a 3 usos cada 10 min). Si la defines, el reset solo funciona por `curl` con el header `x-demo-key` |

`--include=dev` es necesario porque TypeScript es dependencia de desarrollo y se usa en el build.

Prueba: `curl https://TU_API.onrender.com/api/health` debe responder `"status":"ok","db":"up"`. Si falta una variable, los logs de Render muestran exactamente cuál.

## 3. Vercel (frontend)

1. **Add New → Project**, importa el repo.
2. **Root Directory:** `frontend`. Vercel detecta Vite (build `npm run build`, salida `dist`).
3. Variable de entorno: `VITE_API_URL = https://TU_API.onrender.com` (sin `/` final).
4. Deploy. `vercel.json` ya incluye el rewrite para que rutas como `/dashboard` o `/cotizaciones/5/imprimir` funcionen al recargar.

## 4. Cerrar el círculo

1. En Render, cambia `CORS_ORIGIN` a `https://TU_APP.vercel.app,http://localhost:5173` y guarda (se redepliega solo).
2. Abre la app en una ventana de incógnito y recorre: catálogo → carrito → cotización → imprimir → WhatsApp → dashboard → convertir → Kardex → asistente IA → simulador WhatsApp.
3. Actualiza en el `README.md` los enlaces de demo, API y el badge de CI (`TU_USUARIO`).

## Problemas comunes

| Síntoma | Causa probable |
| --- | --- |
| Banner "No se pudo conectar con el servidor" | `VITE_API_URL` mal escrita, o `CORS_ORIGIN` no incluye tu dominio de Vercel |
| Banner "Despertando el servidor…" ~1 min | Normal en Render Free tras 15 min sin tráfico |
| Asistente: "Gemini rechazó la solicitud" | Clave inválida o nombre de modelo incorrecto en `GEMINI_MODEL` |
| Asistente: "Se alcanzó la cuota gratuita" | Límite por minuto/día del free tier; espera o cambia de modelo |
| `relation "products" does not exist` | Falta ejecutar `npm run db:reset` contra Neon |
