# FIRECRAWL — Búsqueda real multicomercio

> **Estado (2026-12-02):** probado contra **Firecrawl real** con dos consultas ("hervidor eléctrico" y "Necesito una lavadora fácil de usar"), además de las pruebas automáticas con respuestas simuladas. Resultados y límites en la sección 6.

## 1. Configuración

Solo en `backend/.env` (archivo ignorado por Git):

```env
FIRECRAWL_API_KEY=tu_clave
DEMO_MODE=false
```

- La clave nunca llega al navegador: el frontend llama a `/api/...` y el backend llama a Firecrawl.
- No uses el prefijo `VITE_`: Vite publicaría la variable en el JavaScript del sitio. `npm run check:secrets` falla si encuentra `FIRECRAWL_API_KEY` o `VITE_FIRECRAWL` en `frontend/`.
- Sin clave, PAUSA funciona en **modo demostración** con productos ficticios.
- `GET /api/health` informa `firecrawlConfigured: true/false`, nunca la clave.

| Variable | Por defecto | Uso |
| --- | --- | --- |
| `DEMO_MODE` | `true` si no hay clave | Fuerza el catálogo ficticio aunque exista clave |
| `SEARCH_LIMIT` | 10 | Resultados pedidos a Firecrawl Search (máx. 20) |
| `SCRAPE_LIMIT` | 5 | Páginas extraídas por búsqueda (máx. 10) |
| `SCRAPE_CONCURRENCY` | 2 | Extracciones simultáneas |
| `CACHE_TTL_SECONDS` | 600 | Caché en memoria de búsquedas completas |
| `FIRECRAWL_TIMEOUT_MS` | 30000 | Tiempo máximo por llamada (la conexión espera un 20 % más, hasta 5 s, para recibir el propio 408 de Firecrawl) |
| `FIRECRAWL_MAX_RETRIES` | 1 | Reintentos ante 429 o falla de red. Un tiempo agotado se reintenta en la búsqueda, **no** en las extracciones |
| `FIRECRAWL_PRODUCT_FORMAT` | `true` | Pide el formato estructurado `product` además de `markdown` |
| `SEARCH_RATE_LIMIT_PER_MINUTE` | 12 | Búsquedas reales por minuto por IP (las de demostración no cuentan) |

## 2. Flujo de una búsqueda

```
"lavadora 9 kg hasta 300 lucas, despacho"
        │  shared/query/parseQuery
        ▼
término: "lavadora" · presupuesto: 300.000 · características: ["9 kg"] · preferencias: {despacho}
        │  queryBuilder: "lavadora 9 kg precio comprar Chile"   (el presupuesto NO va en la consulta)
        ▼
POST /v2/search  { limit: 10, sources:[{type:'web'}], country:'CL', location:'Chile' }
        │  resultFilter: descarta sitios no comerciales, artículos y comparativas; prioriza fichas
        │                (/p/, /product/…) y acepta listas de tiendas; máx. 2 páginas por comercio, 5 en total;
        │                omite por 1 hora los sitios que pidieron iniciar sesión
        ▼
POST /v2/scrape × ≤5  (2 a la vez)  { formats:['markdown','product'], onlyMainContent, location CL/es-CL, blockAds }
        │  ¿pide iniciar sesión?  → se omite y se informa (PAUSA no inicia sesión)
        │  ¿es una lista (≥3 enlaces a fichas)? → listingParser: cada tarjeta con su nombre, precio y enlace
        │                                         (hasta 6 relevantes por página)
        │  ¿es una ficha? → normalizeProduct: valida con Zod, solo CLP, precio/despacho/vendedor/características
        ▼
cada producto válido se envía al navegador apenas está listo (NDJSON)
        ▼
deduplicación por URL normalizada y por marca+modelo · caché 10 min · ranking en shared
```

Código: `backend/src/services/firecrawl/` (cliente y proveedor), `backend/src/services/search/` (consulta, filtro, servicio), `backend/src/services/normalization/normalizeProduct.ts` (fichas) y `listingParser.ts` (listas).

### Listas de tiendas (lo más común en la práctica)

En las pruebas reales, Firecrawl Search devolvió casi solo **páginas de categoría** ("Hervidores | Paris.cl"), no fichas. Tomar el primer precio de esa página como si fuera el de un producto sería inventar un dato, así que PAUSA las lee tarjeta por tarjeta con reglas deterministas (`listingParser.ts`, sin IA):

- Cada producto sale de una tarjeta con **nombre, precio y enlace a su propia ficha**, todos como texto literal de la página. Si falta el nombre o el precio, la tarjeta se descarta.
- Formatos reconocidos (observados el 2026-12-02): tarjeta completa como enlace (Paris, Easy, Falabella, Sodimac) y nombre enlazado con precios a continuación (Lider, abc).
- Etiquetas: "Normal", "Costaba", "Antes" → precio original; "Internet", "Oferta" → precio principal, aunque estén en la línea anterior.
- Tres precios sin etiqueta (Falabella, Paris): el más bajo suele ser el exclusivo con tarjeta de la tienda; se guarda como **condición**, nunca como precio principal. **Cuatro o más precios sin etiqueta: la tarjeta se descarta** en vez de adivinar.
- Se ignoran cuotas, despacho, precios por unidad ("$18.990/un") y accesorios ofrecidos con la compra ("+$24.990 puedes llevar…").
- Solo se toman tarjetas cuyo nombre corresponde a lo buscado (por ejemplo, una cafetera en la lista de "cafeteras y hervidores" no se muestra al buscar un hervidor).
- Despacho y disponibilidad quedan como **no informados** (la tarjeta no los confirma); `sourceUrl` apunta a la lista y `productUrl` a la ficha.
- Si una página es una lista pero no se pudo leer ninguna tarjeta, **no** se convierte en un producto.

### Normalización: qué se acepta y qué no

- **Precio**: del formato `product` si viene; si no, del markdown. Los precios que exigen tarjeta de la tienda (CMR, Cencosud, "precio Ripley", "exclusivo con tarjeta"…) se guardan aparte en `priceConditions` con `requiresStoreCard: true` y no reemplazan al precio general.
- **Moneda**: solo CLP. Un producto en otra moneda se descarta.
- **Despacho**: "despacho gratis" solo si la página lo dice sin condiciones. "Gratis sobre $X" **no** se trata como gratis. Desconocido = `null`.
- **Vendedor**: se distingue tienda / vendedor externo / desconocido cuando la página lo indica.
- **Todo dato faltante es `null`** y la interfaz lo muestra como "No informado por la tienda".
- El texto extraído se limpia (`security/sanitize.ts`): sin HTML, scripts, imágenes, enlaces ni caracteres de control. Ninguna instrucción presente en una página puede cambiar el comportamiento de PAUSA.

## 3. Consumo de créditos

Según la tarifa publicada por Firecrawl al momento de escribir esto (verificar en su sitio antes de planificar):

- Search: ~2 créditos por cada 10 resultados.
- Scrape: ~1 crédito por página (el formato `product` podría tener costo adicional según el plan).

Una búsqueda nueva en PAUSA usa como máximo: **1 Search (10 resultados) + 5 Scrapes ≈ 7 créditos**. Una búsqueda repetida dentro de 10 minutos sale de la caché y no consume créditos.

Controles:

- No se busca mientras la persona escribe: solo al enviar.
- Una búsqueda nueva cancela la anterior (`AbortController` en el navegador; el backend detecta la conexión cerrada y deja de extraer páginas).
- Las búsquedas incompletas (alguna tienda falló) no se guardan en caché, para no repetir un resultado parcial.
- Filtrar y reordenar en Exploración ocurre en el navegador, sin volver a consultar Firecrawl.
- Límite por IP: 12 búsquedas reales por minuto (configurable).

## 4. Errores

| Situación | Lo que ve la persona | Código HTTP de PAUSA |
| --- | --- | --- |
| Sin clave | Modo demostración automático | — |
| Clave inválida (401/403) | "El servicio de búsqueda rechazó la credencial configurada." + botón para usar el modo demostración | 502 |
| Sin créditos (402) | "Se agotaron los créditos del servicio de búsqueda." + modo demostración | 503 |
| Límite de Firecrawl (429) | Se reintenta una vez; si persiste, mensaje y modo demostración | 503 |
| Tiempo agotado en la búsqueda (408 o sin respuesta) | Se reintenta una vez; luego mensaje | 504 |
| Tiempo agotado en una extracción | Esa tienda se marca "Tiempo de espera agotado" (sin reintento) y se sigue con las demás | 200 |
| La tienda pide iniciar sesión | Esa tienda se omite: "La tienda pide iniciar sesión para ver esta página. PAUSA no inicia sesión por ti." | 200 |
| Algunas tiendas fallan | Se muestran los productos obtenidos + aviso "La búsqueda puede estar incompleta" | 200 |
| Ninguna ficha de producto | "No encontramos fichas de producto claras para esta búsqueda. Prueba con otras palabras." | 200 |
| `product` rechazado (400) | Se repite la extracción solo con `markdown` | — |

Los mensajes no incluyen detalles internos ni la clave.

## 5. Pruebas automáticas (simuladas)

`backend/tests/listing.test.ts` prueba el lector de listas con fragmentos sintéticos que reproducen los formatos reales: marca pegada al nombre, URLs de imagen con paréntesis, tres precios sin etiqueta, etiqueta en la línea anterior, accesorios "+$", tarjetas sin precio, pantalla de inicio de sesión (y que se recuerde), y que una extracción lenta no se reintente.

`backend/tests/search.test.ts` usa un `fetch` simulado que imita las respuestas de Firecrawl v2. Cubre: clave válida, sin clave (estado sin exponer secretos), 401, 402, 408, tiempo agotado real del cliente, búsqueda incompleta, precio faltante y despacho desconocido como `null`, caché, streaming NDJSON, búsquedas sin fichas de producto, validación de entradas y límite por IP. La deduplicación y la agrupación del mismo producto se prueban en `shared/tests/ranking.test.ts`.

La cancelación de búsquedas en el backend (conexión cerrada → se detienen las extracciones) **no tiene prueba automática**; queda pendiente.

## 6. Pruebas reales (2026-12-02)

```bash
# con FIRECRAWL_API_KEY en backend/.env
npm run smoke:firecrawl -w backend -- "hervidor eléctrico"
```

El script hace una búsqueda real y muestra cada producto (precio, precio original, condiciones, vendedor y enlace) y el estado de cada fuente.

| Consulta | Resultado |
| --- | --- |
| "hervidor eléctrico" (1.ª versión, antes de leer listas) | **Mal:** 4 "productos" que eran páginas de categoría con el primer precio de la lista (por ejemplo "Hervidor \| Paris.cl — $74.990"). 85 s por una tienda lenta reintentada. Esto motivó `listingParser.ts`. |
| "hervidor eléctrico" (con lector de listas) | 24 productos de Sodimac, Hites, Paris y Easy, cada uno con su ficha. Mercado Libre pidió iniciar sesión y se omitió. 44 s, búsqueda completa. |
| "Necesito una lavadora fácil de usar", hasta $300.000 | 30 productos de abc, Falabella, Sodimac, Lider y Easy. Recomendadas: lavadoras de $149.990–$159.990, con despacho, disponibilidad y facilidad de uso marcados como no informados. 11–47 s (Firecrawl reutiliza su propia caché). |

Hallazgos:

- **abc.cl** ofrece accesorios en cada tarjeta ("+$24.990 puedes llevar un soundbar"); la primera versión del lector los tomó como precio. Corregido y con prueba.
- **Mercado Libre** (`listado.mercadolibre.cl`) mostró una pantalla de inicio de sesión al lector automático. PAUSA lo informa y no lo intenta evitar.
- El formato `product` volvió vacío en las listas (es para fichas); no generó errores.
- Consumo observado: ≈7 créditos por búsqueda nueva (2 de Search + 1 por página).
- Los precios de una muestra se compararon con el texto de la página extraída, **no** con la tienda abierta en un navegador. Los precios pueden variar por comuna, stock y hora; PAUSA muestra la fecha de consulta y enlaza a la ficha oficial.

Pendiente:

1. Revisar en el navegador una muestra de precios contra la tienda real (especialmente precio con tarjeta vs. precio internet en Falabella y Paris).
2. Más consultas variadas (televisor, celular, ropa) para ver otros formatos de tarjeta.
3. Fichas de producto individuales: el lector de fichas (`normalizeProduct.ts`) casi no se ejerció, porque Search devolvió listas.
4. La cancelación en el backend sigue sin prueba automática.

## 7. Uso responsable

- Solo páginas públicas. Nunca se envían cookies, sesiones ni datos de la persona a Firecrawl.
- No hay rastreo masivo: cada búsqueda la inicia una persona y extrae como máximo 5 páginas.
- No se intentan evadir bloqueos ni pantallas de inicio de sesión (si un comercio responde 403 o pide iniciar sesión, se informa y se sigue con los demás).
- PAUSA enlaza siempre a la página oficial del comercio; no copia ni republica catálogos.
- Knasta.cl se usó solo como referencia funcional (variedad de categorías, comparación entre tiendas). No se copió su identidad visual, código ni catálogo.
