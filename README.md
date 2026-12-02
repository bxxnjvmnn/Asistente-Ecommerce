# PAUSA AI — Asistente universal de compras accesibles

**Todas las tiendas. Una sola conversación.**
**Compra sin miedo. Compra sin barreras.**

PAUSA AI es un asistente de compras **independiente** para personas mayores y personas con discapacidad. No es el chatbot de una tienda: busca el mismo producto en varios comercios chilenos, lo compara en lenguaje sencillo y acompaña a la persona paso a paso hasta la página oficial del comercio, donde ella misma decide y paga.

Prototipo para la **Hackathon Tertulias 2026 (Chile)**. Es una demostración local: no está desplegado públicamente, no procesa pagos y no inicia sesión en ninguna tienda.

> **Modo demostración:** sin una API Key de Firecrawl, PAUSA usa un catálogo de 32 productos y 3 tiendas **ficticios**, con precios ficticios. La interfaz lo indica siempre con una franja visible.

---

## Módulos

| Módulo | Qué hace hoy | Documento |
| --- | --- | --- |
| **PAUSA Search** | Búsqueda multicomercio con Firecrawl v2 (Search + Scrape): lee cada tarjeta de las listas de las tiendas, muestra los productos apenas llegan con el estado real de cada tienda, conserva lo obtenido si una tienda falla, y permite **confirmar el precio en la ficha** antes de comprar. Caché de 10 min y modo demostración. | [docs/FIRECRAWL.md](docs/FIRECRAWL.md) |
| **PAUSA Compare** | Recomendación determinista (necesidad 35 %, precio 25 %, características 20 %, despacho 10 %, facilidad de uso 10 %) con el presupuesto como restricción principal; facilidad de uso solo con evidencia; aviso de productos reacondicionados; 3 alternativas y diferencias explicadas en lenguaje sencillo; **el mismo producto en distintas tiendas** agrupado solo con identificadores verificables (código de modelo, o línea + capacidad, sin diferencias de color, tamaño o capacidad); comparador de hasta 3 productos. | [docs/PLAN.md](docs/PLAN.md) |
| **PAUSA Voice** | Dictado y lectura en voz alta con la Web Speech API del navegador (es-CL). El micrófono se apaga solo en los pasos sensibles (inicio de sesión y pago). | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| **PAUSA Access** | 5 perfiles combinables, tamaño de texto, alto contraste, fuente legible, botones grandes, menos movimiento, alertas visuales, atajos de teclado. | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| **PAUSA Guía** | Guía flotante con Document Picture-in-Picture (Chrome/Edge de escritorio) y alternativas cuando no está disponible: panel dentro de PAUSA, página `/guia` y ventana aparte sincronizada. 8 etapas de compra y ayuda contextual. | [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md) |
| **PAUSA Protect** | Analizador de mensajes y enlaces con reglas (pago fuera de la tienda, cuentas personales, códigos SMS, urgencia, dominios parecidos, etc.), **revisión del dominio de destino antes de abrir una tienda**, lecciones breves y escenarios de práctica. | [docs/SECURITY.md](docs/SECURITY.md) |
| **Contrato del asistente** | Herramientas validadas con Zod (`searchProducts`, `compareProducts`, `confirmPrice`, `startPurchaseGuide`…) que un agente de voz (ElevenLabs, módulo del otro integrante) puede llamar sobre los datos reales. ElevenLabs **no** está instalado en esta rama. | [docs/INTEGRACION.md](docs/INTEGRACION.md) |

Hay dos modos de búsqueda:

- **Asistido** (`/`): por voz o texto, conversación con reglas, 3 opciones recomendadas con su explicación.
- **Exploración** (`/explorar`): todos los resultados válidos, filtros por tienda, categoría, precio y características, agrupación del mismo producto entre tiendas.

**VITRINA+** (`/vitrina`) es una tienda de práctica ficticia incluida en PAUSA para mostrar la guía de compra completa sin tocar comercios reales.

---

## Requisitos

- Node.js 20 o superior (probado con npm workspaces).
- Para pruebas end-to-end: Google Chrome instalado (Playwright usa el Chrome del equipo, no descarga navegadores).
- Opcional: una API Key de [Firecrawl](https://firecrawl.dev) para búsquedas reales.

## Inicio rápido

```bash
npm install
cp backend/.env.example backend/.env   # opcional: sin .env funciona en modo demostración
npm run dev
```

- Interfaz: http://localhost:5173
- API: http://127.0.0.1:3001/api/health

`npm run dev` levanta el backend (Express, puerto 3001) y el frontend (Vite, puerto 5173) a la vez.

### Búsquedas reales con Firecrawl

En `backend/.env`:

```env
FIRECRAWL_API_KEY=tu_clave
DEMO_MODE=false
```

La clave **solo** vive en el backend. Nunca la pongas en el frontend ni uses el prefijo `VITE_`. `.env` está en `.gitignore`. Detalles y consumo de créditos en [docs/FIRECRAWL.md](docs/FIRECRAWL.md).

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run dev` | Backend + frontend en modo desarrollo |
| `npm test` | Pruebas unitarias y de integración (shared, backend, frontend) con Vitest |
| `npm run test:e2e` | Pruebas end-to-end con Playwright en Chrome (levanta `npm run dev` si no está corriendo) |
| `npm run typecheck` | Verificación de tipos de los tres paquetes |
| `npm run build` | Compila el frontend |
| `npm run check:secrets` | Revisa que no haya claves ni archivos `.env` versionados |
| `npm run smoke:firecrawl -w backend` | Prueba manual contra Firecrawl real (consume créditos; requiere clave) |
| `npm run sample:firecrawl -w backend -- salida.json "consulta"…` | Guarda una muestra real en JSON para verificarla a mano (consume créditos) |

## Estructura

```
shared/     Modelo de datos (Zod), intérprete de consultas, motor de recomendación, deduplicación y PAUSA Protect.
backend/    API Express: Firecrawl, modo demostración, caché, límites, guías por comercio, seguridad SSRF.
frontend/   React + Vite + Tailwind: modos asistido y exploración, voz, accesibilidad, guía flotante, Protect, VITRINA+.
e2e/        Pruebas Playwright (escritorio y celular).
docs/       Documentación del proyecto.
scripts/    Revisión de credenciales.
```

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/health` | Estado, si el modo demostración está activo, si hay clave configurada (nunca la clave) y límites de consumo |
| POST | `/api/products/search` | Búsqueda completa en una respuesta |
| POST | `/api/products/search/stream` | La misma búsqueda, entregada de a poco (NDJSON): eventos `status`, `planned` (tiendas a revisar), `product`, `source` (resultado de cada tienda), `done` |
| POST | `/api/products/verify-price` | Confirma el precio en la ficha de un comercio conocido (1 crédito; solo búsqueda real; no es un proxy) |
| GET | `/api/demo/products/:id` | Producto del catálogo demostrativo (para VITRINA+) |
| GET | `/api/guides` | Lista de guías disponibles |
| GET | `/api/guides/:retailerId` | Guía de un comercio (o la guía general) |
| POST | `/api/protect/analyze` | Analiza un texto o enlace. **Nunca visita el enlace.** |

## Estado de las pruebas (2026-12-02)

| Suite | Resultado |
| --- | --- |
| shared (Vitest) | 56 pruebas, todas pasan |
| backend (Vitest + Supertest) | 67 pruebas, todas pasan (Firecrawl simulado) |
| frontend (Vitest + Testing Library) | 51 pruebas, todas pasan |
| e2e (Playwright, Chrome de escritorio + vista celular) | 12 pruebas, todas pasan en modo demostración; incluye axe-core (WCAG A/AA) en 10 pantallas, en vista estándar y con alto contraste + texto muy grande |
| Firecrawl real | 8 consultas de 6 categorías y **verificación de 18 fichas**: 15 precios correctos tal como se extrajeron, 2 errores de lectura corregidos (precio por litro), 1 lista desactualizada de la tienda (ahora detectable con "Confirmar precio"). Vestuario no da resultados útiles. Detalle en [docs/FIRECRAWL.md](docs/FIRECRAWL.md#6-pruebas-reales-2026-12-02) |
| `typecheck`, `build`, `check:secrets` | Sin errores |

**Pendiente de prueba real** (no se afirma que funcione hasta probarlo):

- **Firecrawl real**: probado y verificado con una muestra, pero vestuario no funciona bien y los precios con condición (tarjeta de la tienda) no se revisaron en una sesión manual con navegador (ver [docs/FIRECRAWL.md](docs/FIRECRAWL.md)).
- **Integración con ElevenLabs**: el contrato y las herramientas están listos y probados con datos simulados; la conversación real con el agente no se ha probado (ver [docs/INTEGRACION.md](docs/INTEGRACION.md)).
- **Document Picture-in-Picture** en Chrome con ventana visible: las pruebas automáticas cubren la alternativa (panel dentro de PAUSA).
- Lectores de pantalla (NVDA, VoiceOver, TalkBack) y una **auditoría WCAG** formal: no se han hecho. PAUSA no declara cumplimiento WCAG.
- Pruebas con personas mayores y personas con discapacidad: ver [docs/MEDICION_IMPACTO.md](docs/MEDICION_IMPACTO.md).

## Documentación

- [docs/PLAN.md](docs/PLAN.md): arquitectura, decisiones y fases
- [docs/FIRECRAWL.md](docs/FIRECRAWL.md): búsqueda real, créditos y errores
- [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md): guía flotante y guías por comercio
- [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md): accesibilidad y voz
- [docs/SECURITY.md](docs/SECURITY.md): seguridad, privacidad y PAUSA Protect
- [docs/DEMO.md](docs/DEMO.md): guion de la demostración y plan de respaldo
- [docs/INTEGRACION.md](docs/INTEGRACION.md): contratos entre buscador, interfaz, asistente de voz y guía; diferencias con la rama del equipo
- [docs/MEDICION_IMPACTO.md](docs/MEDICION_IMPACTO.md): cómo mediremos el impacto
- [docs/DECLARACION_IA.md](docs/DECLARACION_IA.md): uso de inteligencia artificial en el desarrollo

## Límites honestos del prototipo

- PAUSA **no ve** la página de la tienda: la guía acompaña, pero la persona avanza y confirma cada paso.
- Las guías de Ripley y Paris usan instrucciones generales: sus etiquetas no se pudieron verificar (ver [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md)).
- Los precios y la disponibilidad pueden cambiar, y la lista de una tienda puede estar desactualizada respecto de su ficha. PAUSA indica la fecha de consulta y ofrece confirmar el precio en la ficha antes de comprar.
- PAUSA no clasifica a ninguna tienda como "segura": muestra señales de riesgo observables, sin porcentajes.
