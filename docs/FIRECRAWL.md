# FIRECRAWL — Búsqueda real multicomercio

> **Estado:** implementado y probado con respuestas simuladas de la API. **Aún no se ha ejecutado contra Firecrawl real** porque no se contó con una API Key durante el desarrollo. Ver la sección "Prueba real pendiente".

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
| `FIRECRAWL_TIMEOUT_MS` | 30000 | Tiempo máximo por llamada |
| `FIRECRAWL_MAX_RETRIES` | 1 | Reintentos solo ante 429, tiempo agotado o falla de red |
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
        │  resultFilter: descarta sitios no comerciales, prioriza rutas de ficha (/p/, /product/…),
        │                penaliza listados y portadas, máx. 2 fichas por comercio, máx. 5 en total
        ▼
POST /v2/scrape × ≤5  (2 a la vez)  { formats:['markdown','product'], onlyMainContent, location CL/es-CL, blockAds }
        │  normalizeProduct: valida con Zod, solo CLP, precio/despacho/vendedor/características
        ▼
cada producto válido se envía al navegador apenas está listo (NDJSON)
        ▼
deduplicación por URL normalizada y por marca+modelo · caché 10 min · ranking en shared
```

Código: `backend/src/services/firecrawl/` (cliente y proveedor), `backend/src/services/search/` (consulta, filtro, servicio), `backend/src/services/normalization/normalizeProduct.ts`.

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
| Tiempo agotado (408 o sin respuesta) | Se reintenta una vez; luego mensaje | 504 |
| Algunas tiendas fallan | Se muestran los productos obtenidos + aviso "La búsqueda puede estar incompleta" | 200 |
| Ninguna ficha de producto | "No encontramos fichas de producto claras para esta búsqueda. Prueba con otras palabras." | 200 |
| `product` rechazado (400) | Se repite la extracción solo con `markdown` | — |

Los mensajes no incluyen detalles internos ni la clave.

## 5. Pruebas existentes (simuladas)

`backend/tests/search.test.ts` usa un `fetch` simulado que imita las respuestas de Firecrawl v2. Cubre: clave válida, sin clave (estado sin exponer secretos), 401, 402, 408, tiempo agotado real del cliente, búsqueda incompleta, precio faltante y despacho desconocido como `null`, caché, streaming NDJSON, búsquedas sin fichas de producto, validación de entradas y límite por IP. La deduplicación y la agrupación del mismo producto se prueban en `shared/tests/ranking.test.ts`.

La cancelación de búsquedas en el backend (conexión cerrada → se detienen las extracciones) **no tiene prueba automática**; queda pendiente.

## 6. Prueba real pendiente

```bash
# con FIRECRAWL_API_KEY en backend/.env
npm run smoke:firecrawl -w backend -- "hervidor eléctrico"
```

El script hace una búsqueda real, muestra las fuentes elegidas, los productos normalizados y los datos faltantes. Consume créditos (≈7 por consulta).

Qué revisar en la primera prueba real:

1. Que el filtro elija fichas de producto y no listados.
2. Que los precios coincidan con lo que se ve en la tienda (especialmente precio normal vs. precio con tarjeta).
3. Qué comercios bloquean la extracción y cómo se informa.
4. Si el formato `product` está disponible en la cuenta usada.
5. Tiempos reales de respuesta para ajustar `FIRECRAWL_TIMEOUT_MS`.

## 7. Uso responsable

- Solo páginas públicas. Nunca se envían cookies, sesiones ni datos de la persona a Firecrawl.
- No hay rastreo masivo: cada búsqueda la inicia una persona y extrae como máximo 5 páginas.
- No se intentan evadir bloqueos (si un comercio responde 403, se informa y se sigue con los demás).
- PAUSA enlaza siempre a la página oficial del comercio; no copia ni republica catálogos.
- Knasta.cl se usó solo como referencia funcional (variedad de categorías, comparación entre tiendas). No se copió su identidad visual, código ni catálogo.
