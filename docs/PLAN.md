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
| 2 | Backend: Firecrawl v2, normalización, caché, límites, SSRF, modo demostración, streaming, guías, Protect | Hecha (Firecrawl real: 8 consultas, 18 fichas verificadas) |
| 3 | Frontend: modo asistido, conversación, exploración, comparador, voz, accesibilidad | Hecha |
| 4 | Guía flotante (PiP + alternativas), guías por comercio, VITRINA+ | Hecha (PiP real sin probar con ventana visible) |
| 5 | PAUSA Protect en la interfaz: analizador, lecciones, escenarios | Hecha |
| 6 | Pruebas e2e con Playwright, revisión visual, correcciones | Hecha |
| 7 | Documentación | Hecha |
| 8 | Confiabilidad de datos: verificación de fichas, precios por unidad, categorías sin producto, confirmar precio en la ficha | Hecha (2026-12-02) |
| 9 | Estado real por tienda en la búsqueda progresiva; resultados parciales conservados | Hecha |
| 10 | Mismo producto entre tiendas con identificadores verificables; avisos de reacondicionados; diferencias en lenguaje sencillo | Hecha |
| 11 | Contrato de herramientas para el asistente de voz (ElevenLabs) y revisión del destino antes de abrir una tienda | Hecha; agente real sin probar |
| 12 | Accesibilidad automática con axe-core, foco dentro de los diálogos, adaptaciones comprobadas | Hecha; sin lectores de pantalla ni auditoría |
| 13 | **Segunda etapa** (rama `feature/pausa-polish`): interfaz con modos asistido y exploración, verificación automática de las 3 primeras recomendaciones, copias frescas de Firecrawl (`maxAge`), tiendas lentas al final y tiempos por tienda, costo total solo con precio y despacho conocidos, consentimiento de voz, página de privacidad, selector de fuente real/demostración, PiP probado en Chrome real, preparación desacoplada para ElevenLabs | Hecha (2026-12-02); sin push ni merge |

## 5. Bloqueos y pendientes

1. **Firecrawl real**: 8 consultas de 6 categorías, 18 fichas verificadas y 6 flujos completos con verificación automática ([FIRECRAWL.md](FIRECRAWL.md#65-flujo-completo-con-verificación-automática-segunda-etapa-2026-12-02)). Abiertos también: Ripley y abc sin datos estructurados en la ficha (quedan pendientes de confirmación); Hites y Entel agotan el tiempo con frecuencia. Corregidos: precios por litro/kilo/unidad, marcas pegadas, un modelo mal leído, categorías mostradas como producto. Abiertos: **vestuario** no da resultados útiles; la lista de una tienda puede estar desactualizada (mitigado con "Confirmar precio en la ficha"); precios con tarjeta sin revisión manual en navegador.
2. **Integración del equipo**: `develop` existe y es igual a `feature/pausa-mvp`; aún no incluye los documentos de `origin/main`. Un conflicto previsto en `README.md`. El agente de ElevenLabs no se ha probado con el contrato ([INTEGRACION.md](INTEGRACION.md)).
3. **Guías de Ripley y Paris**: Ripley respondió 403 al acceso automático y Paris carga sus productos con JavaScript. Ambas usan la guía general hasta una revisión manual.
4. **Ficha de producto y carrito de Falabella**: solo se verificó la página pública de resultados.
5. **PiP real**: probado en Chrome 158 con ventana visible, manejado por Playwright ([FLOATING_GUIDE.md](FLOATING_GUIDE.md#7-estado-de-las-pruebas)). Falta repetirlo con una persona y con lector de pantalla.
6. **Accesibilidad**: axe-core sin infracciones en 11 pantallas y en el diálogo de consentimiento (estándar y alto contraste). El protocolo de VoiceOver está preparado pero no ejecutado. La auditoría WCAG sigue pendiente.
7. **Cancelación en el backend**: detener las extracciones cuando se cierra la conexión está implementado, pero sin prueba automática.
8. **Tamaño del bundle**: ~604 KB de JavaScript sin dividir. Conviene separar por ruta (VITRINA+, Comprar seguro, Exploración).

## 6. Próximos pasos sugeridos

1. Ensayar con el equipo el recorrido conjunto (TV de 55" en VITRINA+) y conectar el agente de ElevenLabs con `usePausaTools()`.
2. Vestuario: probar consultas que lleguen a listas de grandes tiendas; revisar a mano los precios con tarjeta.
3. Revisión manual (con navegador, sin iniciar sesión) de las fichas y carritos de Falabella, Ripley y Paris para completar sus guías.
4. Sesiones de prueba con personas usuarias según [MEDICION_IMPACTO.md](MEDICION_IMPACTO.md).
5. Conversaciones con comercios para obtener catálogos autorizados (nuevo `ProductSearchProvider`).
6. Persistir `priceHistory` en una base de datos cuando exista un caso de uso validado.
7. Configurar la retención mínima en ElevenLabs y revisar los términos de Firecrawl antes de cualquier uso con personas reales.
