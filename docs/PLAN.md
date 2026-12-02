# PLAN — Arquitectura, decisiones y fases

## 1. Problema

Comprar en línea obliga a recorrer varias tiendas, cada una con su propio diseño, botones y letra chica. Para muchas personas mayores y personas con discapacidad eso significa depender de otra persona, pagar de más o exponerse a fraudes. Los asistentes que existen hoy pertenecen a una sola tienda.

PAUSA es un asistente **independiente**: no vende, no cobra comisión por recomendar y no completa compras. Busca, compara, explica y acompaña. La persona decide y paga en la página oficial del comercio.

## 2. Arquitectura

```
┌───────────────────────── frontend (React + Vite) ──────────────────────────┐
│ Modo asistido · Exploración · Comparador · Comprar seguro · Accesibilidad  │
│ Motor de conversación (reglas) · Voz (Web Speech API) · Guía flotante (PiP)│
└───────────────┬────────────────────────────────────────────────────────────┘
                │ /api (proxy de Vite en desarrollo)
┌───────────────▼──────────────── backend (Express) ─────────────────────────┐
│ Validación Zod · límites por IP · encabezados de seguridad · CORS          │
│ SearchService ─► ProductSearchProvider                                     │
│                   ├─ FirecrawlProvider (Search → filtro → Scrape)          │
│                   └─ DemoProvider (catálogo ficticio)                      │
│ MemoryCache (TTL + LRU) · GuideRegistry (adaptadores por comercio)         │
│ Protect (reglas, nunca visita enlaces)                                     │
└───────────────┬────────────────────────────────────────────────────────────┘
                │
┌───────────────▼──────────────── shared (TypeScript puro) ──────────────────┐
│ Esquemas Zod (ProductResult, guías, Protect, API) · intérprete de consultas│
│ Motor de recomendación · deduplicación · PAUSA Protect · formato CLP       │
└────────────────────────────────────────────────────────────────────────────┘
```

`shared` se usa en ambos lados: el frontend puede volver a ordenar y filtrar sin otra consulta a Firecrawl, y Protect funciona aunque el backend no responda.

### Arquitectura híbrida (preparada para crecer)

Toda fuente de productos implementa `ProductSearchProvider` (`backend/src/services/search/providers.ts`). Hoy existen dos: Firecrawl y el catálogo demostrativo. Un catálogo autorizado de un comercio, una API oficial o una base de datos central se agregan como un proveedor más, sin cambiar la interfaz.

El modelo `ProductResult` ya incluye lo necesario para eso:

- `canonicalKey`: marca y modelo normalizados, para reconocer el mismo producto entre tiendas.
- `priceHistory[]`: observaciones `{price, observedAt, sourceType}` para un futuro historial de precios con actualizaciones periódicas.
- `sourceType`, `sourceUrl`, `fetchedAt`: de dónde y cuándo vino cada dato.

No hay base de datos en el MVP: el historial queda modelado, no persistido.

## 3. Decisiones técnicas

| Decisión | Motivo |
| --- | --- |
| **Datos desconocidos = `null`**, nunca 0 ni "gratis" | Un precio faltante como $0 o un despacho desconocido como gratis engaña justo a quien más confía. La interfaz muestra "No informado por la tienda". |
| **Motor de conversación con reglas**, sin LLM | Respuestas predecibles, sin costo por consulta, sin enviar conversaciones a terceros. Los mensajes externos nunca pueden cambiar su comportamiento. |
| **Pesos 35/25/20/10/10** como heurística inicial | Se declara como heurística, no como resultado validado. El presupuesto filtra antes de puntuar. |
| **Facilidad de uso solo con evidencia** | "Botones físicos" o "letras grandes" se afirman solo si aparecen en el texto de la tienda. |
| **Resultados de a poco (NDJSON)** | Con Firecrawl una búsqueda puede tardar; mostrar cada producto apenas llega evita la sensación de "se colgó". |
| **Cancelación de búsquedas viejas** | Si la persona busca otra cosa, la búsqueda anterior se aborta (frontend y backend) y no consume más créditos. |
| **Document Picture-in-Picture con alternativas** | Es la única forma, sin extensiones, de mantener una guía visible encima de la tienda. Solo existe en Chrome/Edge de escritorio, así que hay tres alternativas. |
| **Guías con estado de verificación** | Cada paso dice si sus etiquetas están verificadas públicamente, si son generales o si están pendientes. No se inventan nombres de botones. |
| **VITRINA+** | Permite demostrar el acompañamiento completo, hasta el "pago", sin iniciar sesión ni comprar en comercios reales. |
| **Sin base de datos, sin cuentas** | Las preferencias quedan en `localStorage`; la guía activa, en `sessionStorage`. Se pueden borrar desde Accesibilidad. |

Stack: React 19, TypeScript, Vite, Tailwind 4, Lucide, React Router, Zustand · Express 5, Zod 4, dotenv, express-rate-limit · Vitest, Testing Library, Supertest, Playwright.

## 4. Fases

| Fase | Contenido | Estado |
| --- | --- | --- |
| 0 | Estructura monorepo, configuración, `.env.example`, `.gitignore`, revisión de credenciales | Hecha |
| 1 | `shared`: modelo de datos, intérprete de consultas en español chileno ("200 lucas", "un millón y medio"), recomendación, deduplicación, Protect | Hecha |
| 2 | Backend: Firecrawl v2, normalización, caché, límites, SSRF, modo demostración, streaming, guías, Protect | Hecha (Firecrawl real probado con 2 consultas, ver abajo) |
| 3 | Frontend: modo asistido, conversación, exploración, comparador, voz, accesibilidad | Hecha |
| 4 | Guía flotante (PiP + alternativas), guías por comercio, VITRINA+ | Hecha (PiP real sin probar con ventana visible) |
| 5 | PAUSA Protect en la interfaz: analizador, lecciones, escenarios | Hecha |
| 6 | Pruebas e2e con Playwright, revisión visual, correcciones | Hecha |
| 7 | Documentación | Hecha |

## 5. Bloqueos y pendientes

1. **Firecrawl real**: probado el 2026-12-02 con 2 consultas. La primera prueba mostró que Search devuelve sobre todo páginas de categoría; se agregó un lector de listas determinista (`listingParser.ts`) que toma cada producto con su propio precio y enlace. Falta comparar una muestra de precios con la tienda en un navegador, probar más categorías y ejercitar fichas individuales ([FIRECRAWL.md](FIRECRAWL.md#6-pruebas-reales-2026-12-02)).
2. **Guías de Ripley y Paris**: Ripley respondió 403 al acceso automático y Paris carga sus productos con JavaScript. Ambas usan la guía general hasta una revisión manual.
3. **Ficha de producto y carrito de Falabella**: solo se verificó la página pública de resultados.
4. **PiP real**: probar en Chrome con ventana visible (las pruebas automáticas usan la alternativa).
5. **Accesibilidad**: pruebas con lectores de pantalla y auditoría WCAG pendientes.
6. **Cancelación en el backend**: detener las extracciones cuando se cierra la conexión está implementado, pero sin prueba automática.
7. **Tamaño del bundle**: ~572 KB de JavaScript sin dividir. Conviene separar por ruta (VITRINA+, Comprar seguro, Exploración).

## 6. Próximos pasos sugeridos

1. Probar Firecrawl real con 5–10 búsquedas de otras categorías y revisar una muestra de precios en la tienda real.
2. Revisión manual (con navegador, sin iniciar sesión) de las fichas y carritos de Falabella, Ripley y Paris para completar sus guías.
3. Sesiones de prueba con personas usuarias según [MEDICION_IMPACTO.md](MEDICION_IMPACTO.md).
4. Conversaciones con comercios para obtener catálogos autorizados (nuevo `ProductSearchProvider`).
5. Persistir `priceHistory` en una base de datos cuando exista un caso de uso validado.
6. Evaluar voces de mejor calidad (por ejemplo ElevenLabs) solo después de validar el flujo con la voz del navegador.
