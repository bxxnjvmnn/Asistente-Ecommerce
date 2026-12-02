# FIRECRAWL — Búsqueda real multicomercio

> **Estado (2026-12-02):** probado contra **Firecrawl real** con 8 consultas de 6 categorías (televisores, celulares, vestuario, electrodomésticos, aseo y la lavadora del guion) y una **verificación de 18 fichas de producto**: 14 abiertas una por una y comparadas a mano, y 6 confirmadas en vivo con la nueva función "Confirmar precio en la ficha". Resultados, errores encontrados y límites en la sección 6. Las pruebas automáticas usan respuestas simuladas.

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
cada producto válido se envía al navegador apenas está listo (NDJSON),
y cada página de tienda informa su resultado apenas termina (eventos "planned" y "source")
        ▼
deduplicación por URL normalizada y por marca+modelo · caché 10 min · ranking en shared
```

Antes de comprar, la persona puede **confirmar el precio en la ficha** del producto (sección 2.1).

Código: `backend/src/services/firecrawl/` (cliente y proveedor), `backend/src/services/search/` (consulta, filtro, servicio), `backend/src/services/normalization/normalizeProduct.ts` (fichas) y `listingParser.ts` (listas).

### Listas de tiendas (lo más común en la práctica)

En las pruebas reales, Firecrawl Search devolvió casi solo **páginas de categoría** ("Hervidores | Paris.cl"), no fichas. Tomar el primer precio de esa página como si fuera el de un producto sería inventar un dato, así que PAUSA las lee tarjeta por tarjeta con reglas deterministas (`listingParser.ts`, sin IA):

- Cada producto sale de una tarjeta con **nombre, precio y enlace a su propia ficha**, todos como texto literal de la página. Si falta el nombre o el precio, la tarjeta se descarta.
- Formatos reconocidos (observados el 2026-12-02): tarjeta completa como enlace (Paris, Easy, Falabella, Sodimac) y nombre enlazado con precios a continuación (Lider, abc).
- Etiquetas: "Normal", "Costaba", "Antes" → precio original; "Internet", "Oferta" → precio principal, aunque estén en la línea anterior.
- Tres precios sin etiqueta (Falabella, Paris): el más bajo suele ser el exclusivo con tarjeta de la tienda; se guarda como **condición**, nunca como precio principal. **Cuatro o más precios sin etiqueta: la tarjeta se descarta** en vez de adivinar.
- Se ignoran cuotas, despacho, accesorios ofrecidos con la compra ("+$24.990 puedes llevar…") y **precios por unidad de medida** en todos los formatos observados: "$18.990/un", "($2.899 x lt)" (Paris), "$5.713 x lt", "$3.663 x kg", "$471 x un" (Jumbo), "x 100 g", "precio por kilo". Los patrones están en `normalization/patterns.ts` y los usan tanto las listas como las fichas.
- Marca pegada al nombre ("NinjaHervidor", "SamsungLED Smart TV", "TCLQLED"): se separa solo si la dirección de la ficha confirma dónde empieza el nombre.
- Solo se toman tarjetas cuyo nombre corresponde a lo buscado (por ejemplo, una cafetera en la lista de "cafeteras y hervidores" no se muestra al buscar un hervidor).
- Despacho y disponibilidad quedan como **no informados** (la tarjeta no los confirma); `sourceUrl` apunta a la lista y `productUrl` a la ficha.
- Si una página es una lista pero no se pudo leer ninguna tarjeta, **no** se convierte en un producto. Tampoco una página que no es ficha y trae 4 o más precios, ni un resultado sin precio de una tienda que PAUSA no conoce (caso real: "Polerones Hombre para Primavera | Froens — $34.990", que era el primer precio de una categoría).
- Los **comparadores de precios** (Knasta, Solotodo y similares) se descartan: no venden, y PAUSA siempre enlaza a la tienda que vende.

### 2.1 Confirmar el precio en la ficha

La verificación manual mostró que **el precio de una lista puede estar desactualizado** (Lider: la lista decía $249.860; la ficha, $335.990 y agotado). Por eso el diálogo "Comprar con ayuda" ofrece **"Confirmar precio en la ficha de la tienda"** (y el asistente, la herramienta `confirmPrice`):

- `POST /api/products/verify-price { url, expectedPrice }` → `match` | `different` | `not_verifiable` | `unavailable`, con los precios de la ficha, la disponibilidad y una explicación en lenguaje sencillo.
- Lee **solo los datos estructurados schema.org (JSON-LD)** que publica la propia ficha (`structuredData.ts`). Si la ficha publica varios precios (normal, oferta, con tarjeta), se confirma si el precio mostrado está entre ellos; con varios y ninguno coincide, **no se adivina** cuál aplica. Sin datos estructurados: `not_verifiable` ("revisa el precio en la página antes de pagar").
- **No es un proxy**: solo `https`, solo comercios del registro (`merchants.ts`), solo rutas de ficha de producto; nunca devuelve el HTML al navegador; límite propio por IP; caché de 10 minutos. En modo demostración responde 409 (no hay ficha real).
- Costo: 1 crédito por ficha nueva. Solo se ejecuta cuando la persona lo pide.
- Si la ficha publica un único precio distinto, ese pasa a ser el precio del producto en la sesión y se registra en `priceHistory`.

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

Una búsqueda nueva en PAUSA usa como máximo: **1 Search (10 resultados) + 5 Scrapes ≈ 7 créditos**. Confirmar un precio en la ficha: 1 crédito (solo cuando la persona lo pide). Una búsqueda repetida dentro de 10 minutos sale de la caché y no consume créditos.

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
| Se corta la conexión a mitad de búsqueda | Se conservan los productos que ya llegaron, con aviso "búsqueda incompleta" y las tiendas pendientes marcadas | — |
| Error del servicio en la búsqueda (ocurrió 4 veces seguidas el 2026-12-02, luego se normalizó) | "No pudimos completar la búsqueda real." + modo demostración. El servidor registra el detalle técnico (sin la clave) | 502 |

Los mensajes no incluyen detalles internos ni la clave.

## 5. Pruebas automáticas (simuladas)

`backend/tests/listing.test.ts` prueba el lector de listas con fragmentos sintéticos que reproducen los formatos reales: marca pegada al nombre (también en mayúsculas), URLs de imagen con paréntesis, tres precios sin etiqueta, etiqueta en la línea anterior, accesorios "+$", **precios por litro, kilo y unidad**, tarjetas sin precio, categorías de tiendas desconocidas, pantalla de inicio de sesión (y que se recuerde), y que una extracción lenta no se reintente. También prueba "Confirmar precio": precio distinto y agotado, caché, que el HTML nunca vuelva al navegador, que sin datos estructurados no se adivine, y que no funcione como proxy (comercio desconocido, ruta que no es ficha, `http`, IP interna).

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
- En esta primera ronda los precios se compararon solo con el texto de la página extraída. La verificación contra cada ficha está en 6.3. Los precios pueden variar por comuna, stock y hora; PAUSA muestra la fecha de consulta y enlaza a la ficha oficial.

### 6.2 Búsquedas de varias categorías (segunda ronda)

`npm run sample:firecrawl -w backend -- salida.json "consulta 1" "consulta 2"` guarda los productos y fuentes en un JSON para revisarlos.

| Consulta | Productos | Tiendas con resultados | Tiempo total (primer producto) | Observaciones |
| --- | --- | --- | --- | --- |
| "smart tv 50 pulgadas" | 24 | Lider, Ripley, Falabella, Paris | 44 s (16 s) | Mercado Libre pidió iniciar sesión. Un modelo mal leído ("HDR10") y una marca pegada ("SamsungLED"): corregidos. Precio de lista de Lider desactualizado (ver 6.3). |
| "celular samsung galaxy" | 17 | Hites, Falabella, Paris | 54 s (24 s) | Paris mezcla equipos **reacondicionados** con nuevos: ahora se avisa en la tarjeta y no salen primeros salvo que se pidan. Los celulares no traen código de modelo: se agrupan por línea + almacenamiento. Entel no se pudo leer. |
| "polerón hombre" | 3 → **0** | — | 25 s | **Vestuario funciona mal:** Search devuelve tiendas pequeñas de marca (Froens, Kappa, Kannu, Ellesse…) cuyas páginas no se pudieron leer. Los 3 "productos" eran categorías; ahora se descartan. Limitación abierta. |
| "microondas" | 24 | Ripley, Falabella, Sodimac, Easy | 67 s (13 s) | Hites agotó el tiempo; el resto se mostró igual. Buen caso para comparar el mismo producto: TH-MW20DN (Falabella = Sodimac), MM20FBM (Ripley, Easy), TH20S01 (Ripley, Easy). |
| "detergente líquido" | 23 → 22 | Jumbo, Paris, Lider, una tienda pequeña | 40 s; 7 s al repetir | **Error grave encontrado:** se mostraban precios por litro como precio ("Omo 10 litros — $2.899", en vez de $28.990). Corregido y repetido con datos reales: precios correctos. |
| "hervidor eléctrico" (por la API, con estado por tienda) | 24 | Sodimac, Hites, Paris, Easy | 33 s (**2,4 s**) | Sodimac respondió en 2,4 s y sus 6 productos se mostraron mientras Hites tardaba 26 s más. |

La primera ejecución de 4 de estas consultas falló con un error del servicio de búsqueda; minutos después las mismas consultas funcionaron. Ahora el servidor registra el detalle del error.

### 6.3 Verificación de fichas (muestra de 18 productos)

Cada producto extraído de una lista se comparó con **su propia ficha**: nombre, modelo, precio, precio con condición y enlace. Las fichas se abrieron una por una (una solicitud por ficha, sin evadir bloqueos) y se leyeron sus datos estructurados (JSON-LD). Falabella y Ripley bloquean el acceso automático directo (403 / Cloudflare); sus fichas se leyeron con Firecrawl, el mismo servicio que usa PAUSA.

| # | Tienda | Producto | PAUSA (lista) | Ficha | Resultado |
| --- | --- | --- | --- | --- | --- |
| 1 | Lider | TV Kumara KQ50V25 | $249.860 (antes $335.990) | **$335.990, agotado** | ✗ Lista desactualizada (página para buscadores de Lider). Ahora lo detecta "Confirmar precio". |
| 2 | Lider | TV Hisense 50Q4SV | $239.990 | $239.990, agotado | ✓ precio · la lista no informa el stock |
| 3 | Falabella | TV Kumara KQ50V25 | $249.860 | $249.860 | ✓ |
| 4 | Falabella | Microondas Thomas TH-MW20DN | $62.290 | $62.290 / $89.990 | ✓ (también confirmado en vivo) |
| 5 | Falabella | Galaxy A27 5G 128 GB | $259.990 | $259.990 | ✓ |
| 6 | Sodimac | Microondas Thomas TH-MW20DN | $62.290 (antes $89.990) | $62.290 / $89.990 | ✓ |
| 7 | Easy | Microondas Mademsa MM20FBM | $44.990 (antes $99.990) | $44.990 / $99.990 | ✓ |
| 8 | Easy | Microondas Ursus Trotter UT-25KROMM | $79.990 (antes $109.990) | $79.990 / $109.990 | ✓ |
| 9 | Paris | TV Samsung U8000H 50" | $289.990 (antes $459.990) | $289.990 / $459.990 | ✓ precio · ✗ título "SamsungLED…" (corregido) |
| 10 | Paris | Detergente Omo 10 L | **$2.899** | $28.990 | ✗ precio por litro (corregido) |
| 11 | Paris | TV Caixun C50V1UR | $234.990 · condición $224.990 · antes $349.990 | $349.990 / $234.990 / $224.990 | ✓ |
| 12 | Hites | Galaxy A17 128 GB | $179.990 | $179.990 | ✓ |
| 13 | Jumbo | Pack 2 Ariel 2,8 L | **$5.713** | $31.990 | ✗ precio por litro (corregido) |
| 14 | Ripley | Microondas Mademsa MM20FBM | $48.990 · condición $44.990 · antes $89.990 | Normal $89.990 · Internet $48.990 · $44.990 | ✓ (el texto no permitió confirmar que $44.990 exija la tarjeta Ripley) |
| 15–18 | Sodimac, Hites, Paris, Easy | 4 hervidores (confirmación en vivo por la API) | $16.990 · $39.990 · $8.990 · $6.990 | iguales | ✓ |

Resumen:

- **Precio:** 15 de 18 correctos tal como se extrajeron. 2 errores de lectura (precio por litro) quedaron **corregidos**, con pruebas y con la consulta real repetida. 1 caso es una **lista desactualizada de la propia tienda**, que PAUSA no puede evitar al leer listas: por eso se agregó "Confirmar precio en la ficha".
- **Nombre:** coincide en los 18 (salvo mayúsculas); un título con la marca pegada, corregido.
- **Modelo:** cuando la ficha lo informa, coincide (KQ50V25, TH-MW20DN, MM20FBM, UT-25KROMM, C50V1UR, 50Q4SV). En una TV se tomó "HDR10" como modelo; corregido.
- **Enlace:** los 18 llevan a la ficha del producto correcto.
- **Precio con condición:** se guarda aparte y nunca como precio principal. Que exija la tarjeta de la tienda es una inferencia (el texto de la lista no siempre lo dice) y así se informa.
- Esto **no demuestra** que todos los precios sean correctos: es una muestra de un día. Los precios cambian por hora, stock y comuna.

### 6.4 Pendiente

1. Vestuario: buscar una forma de llegar a listas de grandes tiendas (Falabella, Paris, Ripley) para ropa; hoy no hay resultados útiles.
2. Probar los precios con condición en una sesión manual con navegador (qué exige exactamente cada tienda).
3. Revisar precios muy bajos de supermercado (por ejemplo, "Omo doypack 400 ml — $1.000" en Lider) contra su ficha.
4. La cancelación en el backend sigue sin prueba automática.

## 7. Uso responsable

- Solo páginas públicas. Nunca se envían cookies, sesiones ni datos de la persona a Firecrawl.
- No hay rastreo masivo: cada búsqueda la inicia una persona y extrae como máximo 5 páginas.
- No se intentan evadir bloqueos ni pantallas de inicio de sesión (si un comercio responde 403 o pide iniciar sesión, se informa y se sigue con los demás).
- PAUSA enlaza siempre a la página oficial del comercio; no copia ni republica catálogos.
- Los comparadores de precios se excluyen de las búsquedas: PAUSA no reutiliza datos de otros agregadores.
- La verificación de fichas se hizo una solicitud a la vez; cuando una tienda bloqueó el acceso directo (Falabella, Ripley), no se intentó esquivarlo.
- Retención de datos en Firecrawl: la "retención cero" (zero data retention) es una opción de su plan Enterprise; con el plan actual, Firecrawl puede conservar las URLs consultadas y los resultados según sus términos. PAUSA solo le envía consultas de productos y URLs públicas, nunca datos de la persona. Antes de un uso real, revisar sus términos y su DPA ([blog de Firecrawl sobre ZDR](https://www.firecrawl.dev/blog/zero-data-retention)).
- Knasta.cl se usó solo como referencia funcional (variedad de categorías, comparación entre tiendas). No se copió su identidad visual, código ni catálogo.
