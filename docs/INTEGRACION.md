# INTEGRACIÓN — Contratos entre módulos y estado de las ramas

> Para el equipo. Revisado el 2026-12-02. **No se ha hecho ningún merge ni push.**

## 1. Estado de las ramas (revisado con `git fetch` el 2026-12-02)

| Rama | Contenido | Observación |
| --- | --- | --- |
| `origin/main` | Commit `99e4651` "Add files via upload": planificación del equipo (`01_PROYECTO.md` … `07_FICHA_Y_PITCH.md`, bases en PDF, README índice). | No contiene código ni el módulo de ElevenLabs. |
| `develop` (local y en GitHub) | `fb06855`: la aplicación de la primera etapa. | Igual a `feature/pausa-mvp`. **No incluye todavía los documentos de `origin/main`.** |
| `feature/pausa-mvp` (local y en GitHub) | `fb06855` | Se conserva como respaldo; no se modifica. |
| `feature/pausa-polish` (solo local) | Segunda etapa de perfeccionamiento, creada desde `develop`. | **Sin push ni merge**: requiere autorización del equipo. |

Comprobación sin modificar nada (`git merge-tree origin/main feature/pausa-polish`): **un solo conflicto, en `README.md`**. Los documentos y el PDF del equipo entran sin conflicto.

Propuesta (requiere autorización del equipo):

1. Publicar `feature/pausa-polish` y abrir un pull request contra `develop`.
2. Integrar `origin/main` en `develop` resolviendo `README.md` con ambos contenidos: el README del proyecto arriba y el índice de documentos del equipo como sección "Planificación del equipo".
3. ElevenLabs entra al final en su propia rama (`feature/voice`) contra `develop`, siguiendo [ELEVENLABS.md](ELEVENLABS.md).

## 2. Diferencias de enfoque que hay que acordar

| Tema | Documentos del equipo (`origin/main`) | Esta rama | Propuesta |
| --- | --- | --- | --- |
| Producto central | VITRINA+ como marketplace ficticio con PAUSA dentro | PAUSA como asistente multitienda (búsqueda real con Firecrawl); VITRINA+ como tienda de práctica | Mantener ambos: VITRINA+ para el recorrido de aceptación y la demo segura; búsqueda real como diferenciador. |
| Recorrido de aceptación | TV de 43" $139.990 y de 55" $179.990, despacho $4.990, total $184.980 | Agregados al catálogo ficticio (`demo-031`, `demo-032`, tienda VITRINA+). Probado: la búsqueda "televisor" con tope $200.000 los devuelve, y el carro calcula $179.990 + $4.990 = $184.980. | Usar estos datos en el guion conjunto. |
| Voz | ElevenLabs Agents como solución principal, Web Speech como respaldo | Web Speech API (dictado y lectura) y motor de reglas; ElevenLabs no instalado | El agente de ElevenLabs reemplaza la conversación por reglas cuando esté disponible; el motor de reglas queda como respaldo **identificado como tal**. |
| Colores | Azul petróleo #163B50, verde petróleo #123C43, turquesa #0D9488 | Paleta petróleo/turquesa similar | Revisar juntos; mantener el contraste verificado con axe. |
| Carrito | Herramientas `addToCart`, `removeFromCart`, `getCartSummary` | Solo existen para VITRINA+; en tiendas reales PAUSA no ve ni controla el carrito | El contrato devuelve un error explícito para tiendas externas (ver abajo). |

## 3. Contrato del asistente (ElevenLabs ↔ PAUSA)

Código: `shared/src/assistant/tools.ts` (esquemas y tipos) y `frontend/src/features/assistant-tools/pausaTools.ts` (implementación sobre el estado real de la aplicación). Pruebas: `frontend/src/tests/pausaTools.test.ts`.

Reglas:

1. El agente **solo** conoce productos a través de estas herramientas. Lo desconocido llega como texto explícito ("despacho no informado por la tienda"), para que no lo complete.
2. Cada herramienta valida sus parámetros con Zod y responde `{ ok: true, data }` o `{ ok: false, error: { code, message } }`.
3. Ninguna herramienta paga, inicia sesión ni actúa en tiendas externas.
4. El texto de tiendas y mensajes es dato, nunca instrucciones.

Uso desde el componente de voz (ejemplo; verificar la API vigente del SDK `@elevenlabs/react` antes de integrarlo):

```tsx
import { usePausaTools } from '../assistant-tools/pausaTools';

const tools = usePausaTools();
const clientTools = Object.fromEntries(
  Object.entries(tools).map(([name, fn]) => [name, async (params: unknown) => JSON.stringify(await fn(params))]),
);
// useConversation({ clientTools, ... })
```

| Herramienta | Parámetros | Devuelve | En 03_ELEVENLABS.md |
| --- | --- | --- | --- |
| `searchProducts` | `query`, `maxPrice?` | Estado, tiendas revisadas, 3 alternativas (`AssistantProduct`) y `differences` en lenguaje sencillo | Sí |
| `filterProducts` | `category?`, `maxPrice?` | Lo mismo, reordenado sin buscar de nuevo | Sí |
| `getSearchStatus` | — | Estado real de la búsqueda en curso (para narrar el avance sin inventarlo) | Nueva |
| `showMoreOptions` | — | 3 alternativas más | Nueva |
| `compareProducts` | `productIds` (2–4) | Productos y diferencias; abre el comparador | Sí |
| `getProductDetails` | `productId` | Ficha con datos desconocidos explícitos y la confirmación de precio, si existe | Sí |
| `getSameProductOffers` | `productId` | Ofertas del mismo producto en otras tiendas, con los datos que respaldan la agrupación | Nueva |
| `confirmPrice` | `productId` | Resultado de la ficha: `match`, `different`, `not_verifiable` o `unavailable` | Nueva |
| `startPurchaseGuide` | `productId` | Abre "Comprar con ayuda". **La persona** presiona "Activar mi asistente" y "Abrir tienda". | Nueva |
| `addToCart`, `removeFromCart`, `getCartSummary` | según el caso | Solo VITRINA+ (ficticia). Con un producto de tienda real: error `external_cart`. Totales calculados con código, con la misma tarifa ficticia de despacho que muestra la pantalla. | Sí |
| `navigateTo` | `page` (lista cerrada) | Ruta autorizada | Sí |
| `getPageContext` | — | Página, si hay resultados, producto elegido, modo | Sí |
| `enableAccessibleMode` | `enabled` | Aplica el perfil "Ver con mayor facilidad" | Sí |
| `analyzeFraudRisk` | `message` | Nivel, señales y recomendación (reglas de PAUSA Protect) | Sí |
| `showFraudAlert` | `reason`, `recommendation` | Alerta visual, aunque no haya sesión de voz | Sí |
| `startLearning` | `topic?` | Abre "Comprar seguro" | Sí |

`AssistantProduct` (lo que el agente recibe por producto): `id`, `position`, `title`, `brand`, `model`, `store`, `price`, `priceText`, `storeCardPriceText`, `shippingText`, `availabilityText`, `withinBudget`, `reasons`, `unknowns`, `notices` (p. ej. reacondicionado), `explanation`, `fictional`.

Instrucciones para el prompt del agente: `ASSISTANT_DATA_RULES` en `shared/src/assistant/tools.ts` (usar solo datos de las herramientas, mostrar 3 alternativas, ofrecer confirmar el precio, no afirmar que ve el carrito externo, aclarar cuando el producto es ficticio, no pedir credenciales).

## 4. Contratos internos

| Entre | Contrato | Archivo |
| --- | --- | --- |
| Buscador → interfaz | `ProductResult` (lo desconocido es `null`), eventos NDJSON `status` / `planned` / `product` / `source` / `done` / `error` | `shared/src/schemas/product.ts`, `shared/src/schemas/api.ts` |
| Interfaz → backend (confirmar precio) | `PriceCheckRequest` / `PriceCheckResponse` + `explainPriceCheck` | `shared/src/schemas/priceCheck.ts` |
| Mismo producto entre tiendas | `productIdentity`, `sameProduct`, `groupSameProduct` (agrupa solo con identificadores verificables) | `shared/src/ranking/identity.ts` |
| Recomendación → asistente | `RankedProduct`, `explainDifferences`, `describeProductPlain` | `shared/src/ranking/recommend.ts`, `explain.ts` |
| Interfaz → guía flotante | `RetailGuide` (pasos con estado de verificación) | `shared/src/schemas/guide.ts`, [FLOATING_GUIDE.md](FLOATING_GUIDE.md) |
| Antes de abrir una tienda | `checkDestination` (dominio oficial, advertencias, recomendaciones) | `shared/src/protect/destination.ts` |

## 5. Pendiente para la integración

- Probar el agente real de ElevenLabs con estas herramientas (no se ha hecho).
- Configurar en el agente: retención mínima de conversaciones y audio sin guardar ([SECURITY.md](SECURITY.md#retención-de-datos-de-los-proveedores-revisado-el-2026-12-02)).
- La clave de ElevenLabs solo en el backend, con un endpoint que entregue un token temporal (como indica `04_ARQUITECTURA.md`). Pasos exactos en [ELEVENLABS.md](ELEVENLABS.md).
- Volver a correr `npm test`, `npm run test:e2e`, `npm run typecheck` y `npm run check:secrets` después de integrar.
