# FIRECRAWL — Búsqueda real multicomercio

> **Estado (2026-12-02):** probado contra **Firecrawl real** en dos etapas.
> - Primera etapa: 8 consultas de 6 categorías y una **verificación de 18 fichas de producto** (14 comparadas a mano, 6 confirmadas en vivo).
> - Segunda etapa: 6 consultas con el **flujo completo** (búsqueda → ranking → verificación automática de las 3 primeras), con tiempos medidos por tienda (sección 6.5).
>
> Las pruebas automáticas usan respuestas simuladas.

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
| `FIRECRAWL_MAX_AGE_MS` | 600000 (10 min) | Antigüedad máxima aceptada de la copia que Firecrawl guarda de una página de lista. **Sin este valor Firecrawl usa 2 días** ([documentación](https://docs.firecrawl.dev/features/fast-scraping)). La confirmación de fichas siempre pide una copia nueva (`maxAge: 0`) |
| `RETAIL_SEARCH` | `true` | Busca directamente en el buscador de cada gran cadena (§2.3). `false` vuelve a la búsqueda web general |
| `RETAIL_SEARCH_LIMIT` | 8 (1–8) | Cadenas consultadas como máximo por búsqueda |
| `RETAIL_CONCURRENCY` | 4 (1–8) | Cadenas consultadas a la vez |
| `RETAIL_TIMEOUT_MS` | 35000 | Tiempo máximo por cadena en la **búsqueda rápida** (por defecto, §2.4) |
| `RETAIL_EXTENDED_TIMEOUT_MS` | 65000 | Tiempo máximo por cadena en la **búsqueda ampliada** (incluye a las lentas, como Lider) |
| `SEARCH_DEADLINE_MS` | 40000 | Límite global de una búsqueda rápida, con colas y concurrencia incluidas |
| `SEARCH_EXTENDED_DEADLINE_MS` | 80000 | Límite global de una búsqueda ampliada |
| `AUTO_VERIFY_TOP` | 3 (0–5) | Cuántas recomendaciones se confirman automáticamente en su ficha. 0 la desactiva |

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
- Costo: 1 crédito por ficha nueva. Si la ficha ya se extrajo durante la búsqueda, sus datos estructurados quedan en la misma caché y confirmarla cuesta 0 créditos.
- Siempre pide a Firecrawl una copia nueva de la ficha (`maxAge: 0`): una copia guardada podría tener un precio antiguo.
- Si la tienda responde que la ficha no existe (404/410 o un texto como "página no encontrada"), el resultado lleva `pageFound: false`.
- Si la ficha publica un único precio distinto, ese pasa a ser el precio del producto en la sesión y se registra en `priceHistory`.

### 2.2 Verificación automática de las tres primeras recomendaciones

Con Firecrawl configurado, apenas hay resultados el navegador confirma en su ficha las **3 primeras recomendaciones** (`AUTO_VERIFY_TOP`):

- **Empieza mientras la búsqueda sigue** (2026-12-03, `shared/src/verify/plan.ts`): apenas hay 3 alternativas recomendables de al menos 2 tiendas terminadas, se revisan sus fichas, 3 a la vez. Si después aparece una alternativa mejor, se revisa también (máximo 5 fichas por búsqueda, más 1 si hay un precio anormalmente bajo que revisar). Nunca se pide dos veces la misma ficha.
- Una búsqueda nueva cancela la verificación anterior. Ampliar la búsqueda **no** la cancela: conserva lo ya revisado.
- No bloquea: los resultados se ven y se pueden usar mientras tanto.
- El asistente recomienda cuando las mejores alternativas tienen su ficha revisada, aunque otras tiendas sigan respondiendo; en ese caso dice cuáles faltan y que la recomendación es preliminar (ver §2.4).

`shared/src/verify/assess.ts` compara la ficha con lo que PAUSA leyó en la lista. Revisa ocho datos: nombre, modelo, variante, precio normal, precio con condición, disponibilidad, vendedor y enlace.

| Estado | Cuándo | Efecto |
| --- | --- | --- |
| Precio confirmado en la ficha | La ficha publica el mismo precio | Suma a la recomendación ("su precio está confirmado") |
| Precio actualizado desde la ficha | La ficha publica un único precio distinto | Se usa el precio de la ficha y se reordena |
| Agotado según la ficha | La ficha dice agotado | Se excluye de las recomendaciones |
| La ficha muestra otro producto | Marca, variante, color, reacondicionado o código de modelo en conflicto | Se excluye |
| La ficha ya no existe | La tienda responde que no existe | Se excluye |
| Pendiente de confirmación | La ficha no publica datos legibles, no respondió o publica varios precios sin poder elegir | Se muestra igual, con el aviso escrito |

Un código de modelo **solo numérico** en la ficha (Hites publica su SKU interno, por ejemplo "963487001") no se compara como modelo: generaba un falso "otro producto".

### 2.3 Búsqueda directa en las grandes cadenas (2026-12-03)

Con `RETAIL_SEARCH=true` (por defecto), PAUSA **no le pregunta a un buscador web dónde hay televisores**: abre la página de resultados del **buscador interno de cada cadena**, como lo haría una persona en su sitio. Así la búsqueda muestra productos reales de las tiendas que la gente conoce.

| Cadena | Dirección de búsqueda (verificada el 2026-12-03) |
| --- | --- |
| Falabella | `https://www.falabella.com/falabella-cl/search?Ntt={q}` |
| Sodimac | `https://www.sodimac.cl/sodimac-cl/search?Ntt={q}` |
| abc (ex abcdin; La Polar redirige aquí) | `https://www.abc.cl/Busqueda/?q={q}` |
| Paris | `https://www.paris.cl/search/?q={q}` |
| Ripley | `https://simple.ripley.cl/search/{q}` |
| Easy | `https://www.easy.cl/search/{q}` |
| Hites | `https://www.hites.com/search?q={q}` |
| Lider | `https://www.lider.cl/search?q={q}` |

- **Según la categoría** (`shared/src/retailSearch.ts`): tecnología, electrodomésticos y hogar → las 8 (Easy solo en hogar y electrodomésticos); ferretería → Sodimac, Easy, Lider, Falabella; vestuario y calzado → Falabella, Paris, Ripley, Hites. Supermercado, mascotas, cuidado personal, movilidad y ayudas técnicas usan algunas cadenas **y además** la búsqueda web, porque las grandes cadenas no cubren bien esos productos.
- Una página de resultados se lee con el mismo `listingParser` (hasta 6 productos por cadena, cada uno con su enlace a la ficha). Sin el formato `product` (no aplica a listas) y con su propio tiempo máximo (`RETAIL_TIMEOUT_MS`).
- **No verificadas o descartadas:** Jumbo, Santa Isabel, Unimarc, Tottus y PC Factory (su buscador no entregó resultados legibles en la prueba); La Polar redirige a abc.
- **Relevancia:** las tiendas titulan "Smart TV 55''", nunca "televisor". `sameTerm` (`shared/src/text.ts`) reconoce sinónimos, y tanto el filtro de listas como el ranking los usan. Se descartan accesorios y servicios cuando la palabra va antes del producto ("Rack TV", "Llave al muro lavadora", "Instalación de lavadoras") y otros productos que mencionan el buscado ("Proyector … con Google TV", "TV Stick Roku Streaming"). Casos reales en `backend/tests/retail.test.ts`.
- **Precio muy por debajo del resto:** si un producto cuesta menos del 25 % de la mediana de la búsqueda (con 5 precios o más), **no se excluye**: baja en el orden, la tarjeta lo avisa y PAUSA revisa su ficha antes de recomendarlo (una verificación adicional). Si la ficha confirma el precio, recupera casi todo su puntaje.
- Tipos de producto: ver §2.4.

### 2.4 Búsqueda rápida y ampliada, resultados progresivos y precisión (2026-12-03)

**Dos modos** (selector "Rápida / Ampliada" junto al buscador, visible con búsqueda real):

| | Búsqueda rápida (por defecto) | Búsqueda ampliada |
| --- | --- | --- |
| Tiendas | Las que suelen responder en menos del 85 % de `RETAIL_TIMEOUT_MS` (≈ 30 s) y no fallaron dos veces seguidas en los últimos 10 min. Siempre al menos 2 | Todas las de la categoría, incluidas las lentas (Lider) |
| Tiempo por tienda | `RETAIL_TIMEOUT_MS` = 35 s | `RETAIL_EXTENDED_TIMEOUT_MS` = 65 s |
| Límite global | `SEARCH_DEADLINE_MS` = 40 s | `SEARCH_EXTENDED_DEADLINE_MS` = 80 s |

- **Límite global real:** un solo reloj para toda la búsqueda, colas y concurrencia incluidas. Cada página recibe como tiempo máximo lo que quede del límite. Al cumplirse, se entrega lo que haya: las tiendas que no respondieron o no alcanzaron a empezar quedan marcadas ("No respondió dentro de los 40 s de la búsqueda rápida: puedes ampliar la búsqueda").
- **Ninguna tienda se elimina.** Las que se dejaron fuera aparecen en la lista de tiendas con su motivo ("Suele tardar unos 63 s: se consulta en la búsqueda ampliada"), y al terminar aparece el botón **"Buscar también en Lider…"**.
- **Ampliar no repite consultas:** las páginas de resultados leídas en los últimos 10 min se reutilizan ("leída hace un momento, sin costo"); solo se consultan las tiendas que faltaban. Se conservan los productos, las fichas revisadas y la selección.
- **Registro de rendimiento por tienda** (`backend/src/services/search/storeStats.ts`, en memoria, se borra a la hora): tiempo de respuesta (promedio móvil), productos válidos, errores, tiempos agotados y cuántas fichas individuales se pudieron leer. Ordena las tiendas (las rápidas primero) y decide cuáles entran en la búsqueda rápida. Un solo error **no** excluye una tienda: hacen falta 2 fallas seguidas, y aun así solo sale de la rápida por 10 min. Una tienda lenta que responde rápido en una búsqueda ampliada vuelve a la rápida. Diagnóstico: `GET /api/stores/performance` (sin datos de personas).

**Resultados progresivos sin cambios inesperados:**

- Los productos se muestran a medida que llegan; el título dice "(preliminares)" y el texto indica qué tiendas faltan. Las tarjetas dicen qué precio ya se confirmó en la ficha: nada se presenta como verificado si no lo está.
- La primera recomendación del asistente se da cuando las mejores alternativas tienen su ficha revisada, o 20 s después de terminar la búsqueda, o al cumplirse el límite global + 5 s (con lo que haya, diciendo qué no se confirmó).
- **La lista presentada queda fija.** Si después aparece algo mejor, la lista no se reordena ni cambia el producto elegido: un aviso dice "Apareció una alternativa…" y el botón **"Ver alternativas actualizadas"** la muestra cuando la persona quiera. Solo sale de la lista un producto que la ficha confirmó agotado o distinto. Las herramientas del agente (`pausaTools.ts`) usan esa misma lista, así "la opción 2" sigue siendo la misma.

**Precisión: primero pertinencia, después precio** (`shared/src/productKind.ts`). Cada resultado se clasifica como producto principal, accesorio, repuesto, servicio de instalación, producto complementario o reacondicionado. Se excluye de las recomendaciones solo si **no** es lo que la persona pidió:

- "lavadora" → se excluyen "Llave al Muro Lavadora" (repuesto), "Limpia lavadoras" (complementario) e "Instalación de Lavadoras" (servicio).
- "repuesto lavadora" o "filtro para lavadora" → esos mismos productos **sí** se recomiendan.
- "soporte para televisor" → los soportes no se descartan.
- "televisor" → se excluyen "Rack TV", "Panel TV", "Envisual Retroiluminación TV", "TV Stick Roku", "Proyector … con Google TV".
- Reacondicionados: se identifican, pero el nombre no basta para excluirlos; si la lista decía nuevo y la ficha dice reacondicionado, la verificación lo marca como "otro producto" (§2.2).

La tarjeta excluida dice por qué ("Parece un repuesto (por "llave" en el nombre), no el producto que buscas"). Es una lista de palabras en español chileno, no un modelo de lenguaje: un nombre poco común puede clasificarse mal (§6.7).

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

Con la búsqueda directa en las cadenas (§2.3), una búsqueda nueva usa **1 Scrape por cadena: 4 a 8 créditos**, sin Search (salvo en las categorías que la complementan con la búsqueda web: hasta 7 más). Con `RETAIL_SEARCH=false`: **1 Search (10 resultados) + 5 Scrapes ≈ 7 créditos**. La verificación automática suma hasta **3 créditos** (5 como máximo si alguna de las 3 primeras queda excluida y entra otra), y 0 si la ficha ya se leyó en la búsqueda. Confirmar a mano: 1 crédito por ficha nueva. Una búsqueda repetida dentro de 10 minutos sale de la caché y no consume créditos.

Controles:

- No se busca mientras la persona escribe: solo al enviar.
- Una búsqueda nueva cancela la anterior (`AbortController` en el navegador; el backend detecta la conexión cerrada y deja de extraer páginas). También cancela las verificaciones automáticas pendientes.
- Las páginas se extraen **por orden de velocidad** (registro de rendimiento, §2.4): las lentas van al final, para que los primeros productos lleguen antes. La búsqueda rápida no gasta créditos en las tiendas que no alcanzarían a responder.
- Ampliar una búsqueda reutiliza las páginas ya leídas (10 min) y solo paga las tiendas que faltaban.
- Las búsquedas incompletas (alguna tienda falló) no se guardan en caché, para no repetir un resultado parcial.
- Filtrar y reordenar en Exploración ocurre en el navegador, sin volver a consultar Firecrawl.
- Límite por IP: 12 búsquedas reales por minuto (configurable).
- Firecrawl también limita las solicitudes por minuto según el plan: con el plan actual, alrededor de una búsqueda con verificación por minuto (§6.7).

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
3. ~~Revisar precios muy bajos de supermercado ("Omo doypack 400 ml — $1.000" en Lider)~~. Revisado en 6.5: la ficha ya no existía y "$1.000" venía probablemente de un filtro de rango de precios de la lista. Se descartan ahora las líneas "hasta $", "más de $", "entre $" y los rangos "$X - $Y".
4. La cancelación en el backend sigue sin prueba automática.

### 6.5 Flujo completo con verificación automática (segunda etapa, 2026-12-02)

```bash
npm run flow:firecrawl -w backend -- salida.json "consulta 1" "consulta 2"
```

El script hace la búsqueda real, ordena con el mismo ranking de la interfaz, verifica las 3 primeras recomendaciones (hasta 5) y guarda en JSON los tiempos de cada etapa y de cada tienda. Datos de una ejecución; los tiempos varían por hora y por la caché de Firecrawl.

| Consulta | Productos | Primer producto | Total búsqueda | Verificación | Resultado de la verificación |
| --- | --- | --- | --- | --- | --- |
| televisor 50 pulgadas hasta 350 mil | 11 | 6,0 s | 36,4 s | 35,0 s (3 fichas) | 2 Falabella confirmados (KUMARA $249.860); 1 pendiente (la ficha no respondió) |
| celular samsung galaxy a hasta 250 mil | 17 | 45,3 s | 60,1 s | 35,0 s (3) | 3 pendientes: Ripley no publica datos estructurados; Paris no respondió |
| microondas hasta 100 mil | 30 | 10,2 s | 51,5 s | 53,4 s (5) | Easy y Hites confirmados; **Falabella: lista $39.990, ficha $79.990 → precio actualizado** |
| detergente líquido | 23 | 8,1 s | 32,5 s | 38,8 s (5) | **3 fichas de Lider ya no existían** (excluidas); Paris confirmado; 1 tienda fuera del registro queda pendiente |
| zapatillas de hombre talla 42 | 22 | 11,5 s | 62,5 s | 13,1 s (3) | Paris confirmado; 2 de una tienda fuera del registro (16hrs.cl) quedan pendientes |
| lavadora fácil de usar hasta 300 mil | 30 | 10,1 s | 57,4 s | 25,1 s (3) | Mabe LMA5920WDGCL0 confirmado en Sodimac y Falabella ($149.990); abc pendiente (sin datos estructurados) |

Tiempos por tienda observados (extracción de una página de lista): Lider 5–10 s, Ripley 10–11 s, Falabella 11–19 s, Sodimac 10–21 s, Paris 15–21 s, Easy 14–26 s, abc 31 s, Hites 31–35 s (3 de 4 veces agotó el tiempo), Entel 35 s (agotó el tiempo). La llamada a Search tardó 0,3–0,6 s.

Hallazgos y correcciones:

- **Copias de 2 días.** Firecrawl entrega por defecto una copia guardada de hasta 2 días. Con eso, una lista podía mostrar precios viejos. Ahora las listas aceptan copias de hasta 10 minutos y las fichas que se confirman siempre se piden nuevas.
- **Fichas inexistentes (Lider).** Las listas de Lider enlazaban fichas que respondían "no existe". Antes quedaban "pendientes"; ahora se excluyen con el estado "La ficha ya no existe".
- **Falso "otro producto" (Hites).** El SKU numérico de Hites se comparaba como modelo. Corregido, con una prueba que usa el caso real.
- **Precio de lista desactualizado (Falabella).** Microondas Recco: $39.990 en la lista y $79.990 en la ficha. PAUSA usa el precio de la ficha y lo explica.
- **Sin datos estructurados:** Ripley (celulares) y abc no publican JSON-LD en la ficha. Quedan "Pendiente de confirmación"; PAUSA no adivina el precio.
- **Tiendas fuera del registro** (16hrs.cl, pypveryclean.cl): pueden aparecer en resultados, pero no se confirman en su ficha (la verificación solo acepta comercios del registro).
- **Paris y Ripley (televisores):** algunas listas no se pudieron leer ("No se pudieron leer datos de producto válidos"). Limitación abierta.
- Mercado Libre sigue pidiendo iniciar sesión; se informa y se omite.

### 6.6 Búsqueda directa en las grandes cadenas (2026-12-03)

`npm run flow:firecrawl`, con Firecrawl real. Una ejecución por consulta; los tiempos varían según la hora y la caché.

| Consulta | Cadenas | Productos | Primer producto | Total búsqueda | Verificación |
| --- | --- | --- | --- | --- | --- |
| necesito un televisor hasta 350 mil | 8/8 | 48 | 9,3 s | 81,2 s | 5 fichas en 38,3 s |
| lavadora | 7/8 (Lider: tiempo agotado a los 65 s) | 42 | 8,9 s | 94,4 s | 3 fichas en 35,0 s |
| celular | 5/7 (Lider: tiempo agotado; Sodimac: no vende celulares, lista ilegible) | 30 | 10,1 s | 89,8 s | 4 fichas en 37,3 s |
| zapatillas de hombre | 4/4 | 24 | 1,0 s | 12,7 s | 3 fichas en 21,0 s |

Tiempo por cadena (lista de resultados): Falabella 1–10 s, Sodimac 10–20 s, abc 14–25 s, Ripley 13–35 s, Paris 11–32 s, Easy 23–31 s, Hites 9–35 s, **Lider 63 s o tiempo agotado**. Lider define el tiempo total: sin Lider, la búsqueda termina en unos 35 s.

Hallazgos y correcciones:

- **Accesorios recomendados primero.** En la primera ronda, "televisor" recomendaba "Rack TV" y "STREAMING TV ROKU" (Easy), y "lavadora" recomendaba "Llave al Muro Lavadora" ($16.990), "Limpia lavadoras" ($1.890) e "Instalación de Lavadoras" (Sodimac). El ranking favorece el precio más bajo, así que cualquier accesorio que pasara el filtro quedaba primero. Corregido con la lista de accesorios y el aviso de precio muy bajo (§2.3).
- **"Smart TV" no contaba como televisor en el ranking.** Quedaba con necesidad 0 frente a los títulos que dicen "Televisor". Corregido con sinónimos en el ranking.
- Resultado con los datos reales de esta ronda, ordenados de nuevo con las correcciones (sin volver a consultar): televisor → Televisor portátil 14" (Easy, $99.990), Smart TV 32" Caixun (abc, $119.990) y Smart TV 32" Roku (Sodimac, $129.990); lavadora → Mademsa 6 kg (Hites, $99.990), Mademsa 9 kg (Easy, $114.990) y Hisense 10 kg (Ripley, $149.990); celular → Motorola G06 (Ripley, $119.990), G17 (Paris, $149.990) y Galaxy A17 (Hites, $179.990). El televisor de 7" ($58.990) sigue en la lista, con el aviso de precio.
- "zapatillas de hombre" falló una vez con "No pudimos leer las páginas de las tiendas" (las 4 cadenas a la vez, justo después de otra búsqueda de 8 cadenas). Al repetirla funcionó (24 productos, 0 errores). No se pudo reproducir; queda como observación.

### 6.7 Búsqueda rápida y resultados progresivos (2026-12-03)

`npm run flow:firecrawl`, con Firecrawl real y la misma lógica que la interfaz (verificación anticipada con `shared/src/verify/plan.ts`, misma regla para la primera recomendación). Una ejecución por consulta, con el equipo despierto (`caffeinate`). Valores por defecto: `RETAIL_TIMEOUT_MS=35000`, `SEARCH_DEADLINE_MS=40000`.

**Antes y después** (antes = §6.6: tiempo por tienda de 60 s, todas las tiendas, verificación al terminar la búsqueda):

| Consulta | | Primer producto | Búsqueda completa | Primera recomendación | Fichas revisadas | Tiendas | Pertinentes | Llamadas a Firecrawl (créditos) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| lavadora | antes | 8,9 s | 94,4 s | ≈ 129 s | al final, +35,0 s | 7/8 | — | ≈ 11 |
| | **después (rápida)** | **7,3 s** | **27,9 s** | **45,1 s** | 52,2 s | 5/6 (+2 para la ampliada) | 30 de 30 | 11 (9 informados) |
| televisor hasta 350 mil | antes | 9,3 s | 81,2 s | ≈ 120 s | al final, +38,3 s | 8/8 | — | ≈ 13 |
| | **después (rápida)** | **11,0 s** | **32,3 s** | **45,1 s** | 57,1 s | 6/6 (+2) | 29 de 36 | 10 (9 informados) |
| celular | antes | 10,1 s | 89,8 s | ≈ 127 s | al final, +37,3 s | 5/7 | — | ≈ 11 |
| | **después (rápida)** | **10,1 s** | **24,3 s** | **44,5 s** | 65,9 s | 4/5 (+2) | 24 de 24 | 9 (8 informados) |
| televisor, **ampliada** después de la rápida | después | 0,0 s (caché) | 73,2 s | 85,2 s | 86,7 s | 8/8 (2 sin costo) | 36 de 48 | 7 |

- "Antes, primera recomendación" = búsqueda completa + verificación (el asistente esperaba ambas). "Después" = cuando el asistente recomienda. En las tres consultas fue el **límite de 45 s** (40 s + 5 s): las fichas se piden siempre frescas y Firecrawl tardó 20–35 s en cada una. A los 45 s se recomienda con lo que haya y lo no confirmado queda marcado como pendiente. Al final, las 3 primeras quedaron confirmadas en televisor, 2 de 3 en celular y 0 de 3 en lavadora (Easy y Ripley no publican datos legibles en la ficha: "Pendiente de confirmación").
- **Créditos:** similares por búsqueda (9–11 en la rápida, verificación incluida). Ampliar costó 7 en vez de 8 + verificación, porque las listas ya leídas no se pagan de nuevo.
- **Tiendas lentas:** Hites (≈ 40 s esperado) y Lider (≈ 42–65 s) quedaron para la búsqueda ampliada, con su motivo. En la ampliada Lider respondió en 64,5 s y entró.
- **Accesorios entre las 3 primeras: ninguno** (antes, en lavadora: "Llave al Muro", "Limpia lavadoras", "Instalación"). Las 3 primeras de la rápida: lavadora → Mademsa 9 kg (Easy, $114.990), Hisense 10 kg (Ripley, $149.990), BZG 9,5 kg (Easy, $159.990); celular → Moto G17 (Paris, $149.990), Moto G Max (abc, $249.990), Edge 70 (Falabella, $449.990); televisor → televisor 7" (Easy, $79.990), portátil 14" (Easy, $99.990), Smart TV 32" Roku (Sodimac, $129.990).
- **Cancelación:** probada con respuestas simuladas (`retail.test.ts`, "Cancelación"); no se midió con Firecrawl real.

**Hallazgos de esta ronda:**

- **Límite de solicitudes de Firecrawl por minuto.** Tres búsquedas seguidas lo agotaron ("Consumed (req/min): 17, Remaining: 0"): "celular" falló entera y "televisor" perdió 5 tiendas. Una búsqueda rápida con verificación hace 9–11 solicitudes, así que el plan actual permite **alrededor de una búsqueda por minuto**. Corregido: un 429 ya no cuenta como falla de la tienda en su registro de rendimiento, y si todas las tiendas responden 429 la persona ve "El servicio de búsqueda está recibiendo demasiadas solicitudes" en vez de "No pudimos leer las páginas".
- **Corte por el límite total:** tampoco cuenta como falla de la tienda (pudo empezar tarde por la cola), y cada medición se acota al tiempo máximo por tienda. En una búsqueda medida con el equipo suspendido, los tiempos inflados y los cortes sacaron a 6 tiendas de la búsqueda rápida siguiente; con la corrección eso ya no ocurre (`retail.test.ts`).
- **Mediciones descartadas:** con la tapa del computador cerrada, macOS lo suspende aunque haya un proceso trabajando; esas búsquedas midieron 64–213 s y se repitieron. Para medir: `caffeinate -dims npm run flow:firecrawl …` con la tapa abierta.
- **Lo que no mejora:** el primer producto sigue en 7–11 s (lo que tarda la tienda más rápida), y una recomendación con las 3 fichas confirmadas sigue tomando unos 50–65 s.
- La ampliada usó sus 5 revisiones de ficha antes de que terminaran las tiendas lentas; 2 de sus 3 primeras finales quedaron "sin revisar" (se muestran así, no como confirmadas).

## 7. Uso responsable

- Solo páginas públicas. Nunca se envían cookies, sesiones ni datos de la persona a Firecrawl.
- No hay rastreo masivo: cada búsqueda la inicia una persona y extrae como máximo 8 páginas de resultados (una por cadena) o 5 páginas con la búsqueda web. Solo se usa el buscador público de cada tienda, igual que una persona.
- No se intentan evadir bloqueos ni pantallas de inicio de sesión (si un comercio responde 403 o pide iniciar sesión, se informa y se sigue con los demás).
- PAUSA enlaza siempre a la página oficial del comercio; no copia ni republica catálogos.
- Los comparadores de precios se excluyen de las búsquedas: PAUSA no reutiliza datos de otros agregadores.
- La verificación de fichas se hizo una solicitud a la vez; cuando una tienda bloqueó el acceso directo (Falabella, Ripley), no se intentó esquivarlo.
- Retención de datos en Firecrawl: la "retención cero" (zero data retention) es una opción de su plan Enterprise; con el plan actual, Firecrawl puede conservar las URLs consultadas y los resultados según sus términos. PAUSA solo le envía consultas de productos y URLs públicas, nunca datos de la persona. Antes de un uso real, revisar sus términos y su DPA ([blog de Firecrawl sobre ZDR](https://www.firecrawl.dev/blog/zero-data-retention)).
- Knasta.cl se usó solo como referencia funcional (variedad de categorías, comparación entre tiendas). No se copió su identidad visual, código ni catálogo.
