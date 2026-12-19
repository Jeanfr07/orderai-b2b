# Guion de demo (90 segundos)

**Preparación (antes de la llamada):** abre la app 2 minutos antes para despertar Render, pulsa **Restaurar datos demo** en el Dashboard y deja abierta la pestaña del Catálogo.

| Tiempo | Qué muestras | Qué dices |
| --- | --- | --- |
| 0:00–0:10 | Catálogo con badges de stock crítico | "OrderAI es un mini ERP B2B para una distribuidora industrial de Arequipa: catálogo en soles, stock real desde PostgreSQL." |
| 0:10–0:30 | Abre **Asistente IA** → botón **Cotizar para minera** | "Le pido una cotización en lenguaje natural. El agente no escribe SQL: usa 4 herramientas tipadas, valida stock real y el servidor calcula el IGV del 18 %." Abre **Ver qué consultó el agente**. |
| 0:30–0:45 | En la tarjeta: **Enviar por WhatsApp** y luego **Vista imprimible / PDF** | "Se guarda con código único COT-2026, vencimiento, se envía por wa.me o se imprime como PDF." |
| 0:45–1:00 | **Convertir a pedido** → ir a **Kardex** del producto | "Al convertir, una sola transacción descuenta stock de forma atómica y registra la salida en el Kardex. Si no alcanza, hace rollback y devuelve 409 con el SKU." |
| 1:00–1:15 | Pestaña **Simulador WhatsApp** → "¿Cómo va mi pedido?" | "El mismo agente atiende WhatsApp por un webhook. Reconoce al cliente por su número; pasar a la API oficial de Meta solo cambia el adaptador." |
| 1:15–1:30 | **Dashboard**: KPIs y ventas por canal | "KPIs en SQL: ventas del mes, cotizaciones abiertas, SKUs críticos y ventas por canal web, IA y WhatsApp. Todo con TypeScript estricto, Zod, 41 pruebas y CI en GitHub Actions." |

**Si algo falla en vivo:** el asistente puede tardar si la cuota gratuita está al límite; usa el carrito (Catálogo → Carrito → Guardar cotización) para mostrar el mismo flujo sin IA.

## GIF de 30 segundos

Graba (ScreenToGif en Windows, Kap en macOS, Peek en Linux) a 1280×800: Asistente → cotización → Convertir → Kardex → Dashboard. Guárdalo como `docs/screenshots/demo.gif` y descomenta la línea del GIF en el README.
