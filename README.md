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
| **PAUSA Search** | **Busca directamente en el buscador de las grandes cadenas de Chile** (Falabella, Paris, Ripley, Sodimac, Easy, Lider, Hites y abc, según la categoría), con Firecrawl v2 (Scrape; Search como complemento): lee cada tarjeta de las listas de las tiendas, muestra los productos apenas llegan con el estado real y el tiempo de cada tienda (las lentas se extraen al final), conserva lo obtenido si una tienda falla, y **confirma automáticamente en su ficha las 3 primeras recomendaciones** (nombre, modelo, variante, precio, precio con condición, disponibilidad, vendedor y enlace). Caché de 10 min y modo demostración. | [docs/FIRECRAWL.md](docs/FIRECRAWL.md) |
| **PAUSA Compare** | Recomendación determinista (pesos relativos: necesidad 35, precio 25, características 20, despacho 10, facilidad de uso 10, disponibilidad 5) con el presupuesto como restricción principal; excluye lo que la ficha confirma agotado, inexistente u otro producto; costo total solo cuando se conocen precio y despacho; facilidad de uso solo con evidencia; aviso de productos reacondicionados; 3 alternativas y diferencias explicadas en lenguaje sencillo; **el mismo producto en distintas tiendas** agrupado solo con identificadores verificables (código de modelo, o línea + capacidad, sin diferencias de color, tamaño o capacidad); comparador de hasta 3 productos. | [docs/PLAN.md](docs/PLAN.md) |
| **PAUSA Voice** | Botón **"Ayuda por voz"** en todas las páginas: lee respuestas, resultados, cada página y los controles a los que se llega con Tab, para personas con baja visión. Dictado y lectura en voz alta con la Web Speech API del navegador (es-CL), con **consentimiento informado** antes del primer uso del micrófono (revocable). El micrófono se apaga solo en los pasos sensibles (inicio de sesión y pago). | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| **PAUSA Access** | 5 perfiles combinables, tamaño de texto, alto contraste, fuente legible, botones grandes, menos movimiento, alertas visuales, atajos de teclado. | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| **PAUSA Guía** | Guía flotante con Document Picture-in-Picture (Chrome/Edge de escritorio) y alternativas cuando no está disponible: panel dentro de PAUSA, página `/guia` y ventana aparte sincronizada. 8 etapas de compra y ayuda contextual. | [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md) |
| **PAUSA Protect** | Analizador de mensajes y enlaces con reglas (pago fuera de la tienda, cuentas personales, códigos SMS, urgencia, dominios parecidos, etc.), **revisión del dominio de destino antes de abrir una tienda**, lecciones breves y escenarios de práctica. | [docs/SECURITY.md](docs/SECURITY.md) |
| **Contrato del asistente** | Herramientas validadas con Zod (`searchProducts`, `compareProducts`, `confirmPrice`, `startPurchaseGuide`…) (18 en total) que un agente de voz puede llamar sobre los datos reales, probadas con un agente simulado. ElevenLabs **no** está instalado: se conectará en la última etapa sin tocar el resto. | [docs/ELEVENLABS.md](docs/ELEVENLABS.md) |

Hay dos modos de búsqueda:

- **Asistido** (`/`): por voz o texto, una pregunta a la vez, como máximo 3 opciones recomendadas con su explicación en lenguaje sencillo.
- **Exploración** (`/explorar`): todos los resultados válidos, filtros por tienda, categoría, precio, características, "solo con precio confirmado" y "ocultar agotados", orden por precio o costo total, y agrupación del mismo producto entre tiendas.

Y dos fuentes de datos, independientes entre sí:

- **Tiendas reales:** Firecrawl, productos reales, resultados progresivos.
- **Demostración:** catálogo ficticio identificado siempre como tal, sin usar Firecrawl.

Con Firecrawl configurado, un selector en Inicio y en Exploración permite elegir la fuente. Ambas funcionan con el asistente, las recomendaciones, la comparación y la guía.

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
| `npm run test:e2e` | Pruebas end-to-end con Playwright en Chrome (levanta `npm run dev` si no está corriendo). En macOS, si la pantalla se apaga Chrome deja de dibujar y las pruebas se cuelgan: usar `caffeinate -d npm run test:e2e`. Un `npm run dev` que lleva muchas horas abierto también puede volverlas lentas: reiniciarlo |
| `npm run typecheck` | Verificación de tipos de los tres paquetes |
| `npm run build` | Compila el frontend |
| `npm run check:secrets` | Revisa que no haya claves ni archivos `.env` versionados |
| `npm run smoke:firecrawl -w backend` | Prueba manual contra Firecrawl real (consume créditos; requiere clave) |
| `npm run sample:firecrawl -w backend -- salida.json "consulta"…` | Guarda una muestra real en JSON para verificarla a mano (consume créditos) |
| `npm run flow:firecrawl -w backend -- salida.json "consulta"…` | Flujo real completo: búsqueda, ranking y verificación automática, con tiempos por etapa y por tienda (consume créditos) |
| `npm run check:pip` | Prueba real de la guía flotante (Document PiP) en Chrome con ventana visible; requiere `npm run dev` en modo demostración |
| `npm run check:voice -- chrome voz.wav` | Diagnóstico real del reconocimiento de voz en Chrome o Brave con audio real (ver docs/ACCESSIBILITY.md §4.1) |
| `npm run brand:audit` | Lista las menciones del nombre comercial fuera de `shared/src/brand.ts` (preparación del cambio de nombre; solo lee) |
| `npm run agent:tools -w shared` | Imprime las 18 herramientas (nombre, descripción, JSON Schema) y las reglas de datos para configurar el agente de voz |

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
| POST | `/api/products/verify-price` | Confirma el precio en la ficha de un comercio conocido (1 crédito, 0 si la ficha se leyó en la búsqueda; solo búsqueda real; no es un proxy). Devuelve también título, marca, modelo y vendedor de la ficha, y si la ficha existe |
| GET | `/api/demo/products/:id` | Producto del catálogo demostrativo (para VITRINA+) |
| GET | `/api/guides` | Lista de guías disponibles |
| GET | `/api/guides/:retailerId` | Guía de un comercio (o la guía general) |
| POST | `/api/protect/analyze` | Analiza un texto o enlace. **Nunca visita el enlace.** |

## Estado de las pruebas (2026-12-03)

| Suite | Resultado |
| --- | --- |
| shared (Vitest) | 76 pruebas, todas pasan (incluye tipos de producto según la intención, precios anormalmente bajos y el planificador de verificación anticipada) |
| backend (Vitest + Supertest) | 90 pruebas, todas pasan (Firecrawl simulado; incluye búsqueda rápida y ampliada, límite global, caché al ampliar, cancelación, límite de solicitudes de Firecrawl, registro de rendimiento por tienda y títulos reales de las grandes cadenas) |
| frontend (Vitest + Testing Library) | 74 pruebas, todas pasan; incluye las 18 herramientas con un agente de voz simulado, el reconocimiento de voz simulado, la ayuda por voz con síntesis simulada (cola sin repeticiones) y los resultados progresivos (verificación anticipada, lista estable, sin consultas duplicadas) |
| e2e (Playwright, Chrome de escritorio + vista celular) | 18 pruebas (incluye la ayuda por voz con teclado), todas pasan en modo demostración. Incluye axe-core (WCAG A/AA) en 11 pantallas y en el diálogo de consentimiento de voz, en vista estándar y con alto contraste + texto muy grande; también reducir movimiento y el menú en celular |
| Firecrawl real | **Búsqueda rápida (2026-12-03):** búsqueda completa en 24–32 s (antes 81–94 s) y primera recomendación a los 45 s (antes ≈ 120–129 s), sin accesorios entre las 3 primeras; la ampliada agrega Lider y Hites ([detalle](docs/FIRECRAWL.md#67-búsqueda-rápida-y-resultados-progresivos-2026-12-03)). **Grandes cadenas:** "televisor" 8/8 cadenas y 48 productos; "lavadora" 7/8; "celular" 5/7; "zapatillas de hombre" 4/4. Lider tarda 60 s o más ([detalle](docs/FIRECRAWL.md#66-búsqueda-directa-en-las-grandes-cadenas-2026-12-03)). Primera etapa: 8 consultas y **verificación de 18 fichas** ([detalle](docs/FIRECRAWL.md#6-pruebas-reales-2026-12-02)). Segunda etapa: **6 flujos completos con verificación automática** y tiempos por tienda ([detalle](docs/FIRECRAWL.md#65-flujo-completo-con-verificación-automática-segunda-etapa-2026-12-02)). Vestuario sigue dando pocos resultados útiles |
| Guía flotante (Document PiP) | Probada en Chrome 158 de escritorio con ventana visible (`npm run check:pip`, manejada por Playwright) |
| `typecheck`, `build`, `check:secrets` | Sin errores |

**Pendiente de prueba real** (no se afirma que funcione hasta probarlo):

- **Firecrawl real**: probado y verificado con una muestra, pero vestuario no funciona bien y los precios con condición (tarjeta de la tienda) no se revisaron en una sesión manual con navegador (ver [docs/FIRECRAWL.md](docs/FIRECRAWL.md)).
- **Integración con ElevenLabs**: postergada a la última etapa. El contrato y las 18 herramientas están listos y probados con un agente simulado; la conversación real no se ha probado ni se confirmó el ID de la voz "Javiera" (ver [docs/ELEVENLABS.md](docs/ELEVENLABS.md)).
- **Document Picture-in-Picture**: probado de forma automatizada con ventana visible, no con una persona ni con lector de pantalla; en tiendas reales PAUSA no ve ni controla la página.
- Lectores de pantalla (NVDA, VoiceOver, TalkBack) y una **auditoría WCAG** formal: no se han hecho (hay un protocolo de VoiceOver preparado). PAUSA no declara cumplimiento WCAG.
- **Ley 21.719** (vigente desde el 15 de octubre de 2027, según la Ley 21.855): PAUSA se diseñó anticipadamente considerando sus exigencias, pero no tiene revisión legal ni certificación y no declara cumplimiento (ver [docs/SECURITY.md](docs/SECURITY.md)).
- Pruebas con personas mayores y personas con discapacidad: ver [docs/MEDICION_IMPACTO.md](docs/MEDICION_IMPACTO.md).

## Documentación

- [docs/PLAN.md](docs/PLAN.md): arquitectura, decisiones y fases
- [docs/FIRECRAWL.md](docs/FIRECRAWL.md): búsqueda real, créditos y errores
- [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md): guía flotante y guías por comercio
- [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md): accesibilidad y voz
- [docs/SECURITY.md](docs/SECURITY.md): seguridad, privacidad y PAUSA Protect
- [docs/DEMO.md](docs/DEMO.md): dos recorridos de demostración (productos reales y respaldo ficticio)
- [docs/INTEGRACION.md](docs/INTEGRACION.md): contratos entre buscador, interfaz, asistente de voz y guía; estado de las ramas
- [docs/ELEVENLABS.md](docs/ELEVENLABS.md): guía de integración del agente de voz (rama `feature/elevenlabs`, última etapa)
- [docs/VALIDACION_MANUAL.md](docs/VALIDACION_MANUAL.md): pruebas manuales paso a paso (aún no realizadas)
- [docs/MARCA.md](docs/MARCA.md): cómo cambiar el nombre comercial
- `/privacidad` (en la aplicación): política de privacidad del prototipo
- [docs/MEDICION_IMPACTO.md](docs/MEDICION_IMPACTO.md): cómo mediremos el impacto
- [docs/DECLARACION_IA.md](docs/DECLARACION_IA.md): uso de inteligencia artificial en el desarrollo

## Límites honestos del prototipo

- PAUSA **no ve** la página de la tienda: la guía acompaña, pero la persona avanza y confirma cada paso.
- Las guías de Ripley y Paris usan instrucciones generales: sus etiquetas no se pudieron verificar (ver [docs/FLOATING_GUIDE.md](docs/FLOATING_GUIDE.md)).
- Los precios y la disponibilidad pueden cambiar, y la lista de una tienda puede estar desactualizada respecto de su ficha. PAUSA indica la fecha de consulta y ofrece confirmar el precio en la ficha antes de comprar.
- PAUSA no clasifica a ninguna tienda como "segura": muestra señales de riesgo observables, sin porcentajes.
