# SECURITY — Seguridad, privacidad y PAUSA Protect

## 1. Principios

1. **PAUSA no pide, no ve y no guarda** contraseñas, PIN, claves bancarias, códigos SMS, datos completos de tarjetas ni credenciales de comercios.
2. **PAUSA no paga ni compra.** La persona compra y paga en la página oficial del comercio.
3. **El contenido externo no es confiable.** Lo que dice una página o un mensaje nunca cambia el comportamiento de PAUSA.
4. **Sin juicios que no podemos respaldar.** No hay sellos de "tienda segura" ni porcentajes de probabilidad de fraude. Un comercio desconocido no es un comercio fraudulento.
5. **Lo mínimo indispensable.** Sin cuentas, sin base de datos, sin grabaciones.

## 2. Credenciales

- `FIRECRAWL_API_KEY` vive **solo** en `backend/.env`, que está en `.gitignore` (`.env`, `.env.*`, excepto `.env.example`).
- `backend/.env.example` no tiene valores reales.
- Nunca se usa el prefijo `VITE_` para la clave (Vite lo expondría en el navegador).
- `GET /api/health` informa si la clave existe, nunca su valor. Los mensajes de error no incluyen la clave ni detalles internos.
- `npm run check:secrets` revisa los archivos versionados: falla ante un `.env` versionado, un texto con forma de clave de Firecrawl (`fc-…`) fuera de las pruebas, o cualquier mención de `FIRECRAWL_API_KEY` / `VITE_FIRECRAWL` en el frontend.

## 3. Backend

| Medida | Detalle |
| --- | --- |
| Escucha solo en `127.0.0.1` | No queda expuesto en la red local durante el desarrollo |
| CORS | Solo el origen de `FRONTEND_URL` |
| Encabezados | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` |
| Tamaño de solicitudes | JSON de 16 KB como máximo |
| Validación | Todas las entradas con Zod (consulta de 2–200 caracteres, mensajes de hasta 2000, URLs de hasta 2048, identificador de guía `^[a-z0-9-]{1,40}$`) |
| Límites por IP | 120 solicitudes/min a la API; 12 búsquedas reales/min (las de demostración no cuentan) |
| Errores | Mensajes en lenguaje claro, sin trazas ni detalles internos |

### No es un proxy

El backend **no descarga URLs que envíe la persona**. Las únicas llamadas salientes van a la API de Firecrawl, con una consulta construida por PAUSA. `POST /api/protect/analyze` analiza un enlace como texto, sin visitarlo (hay una prueba que lo verifica con una dirección interna).

### Protección SSRF en las URLs que llegan de Firecrawl

Antes de pedir una extracción y antes de mostrar un enlace o imagen, `security/urlSafety.ts` rechaza:

- Protocolos distintos de `http:` y `https:` (`javascript:`, `data:`, `file:`…).
- URLs con usuario o contraseña (`https://user@host`).
- Puertos distintos de 80 y 443.
- `localhost`, `*.local`, `*.internal`, `*.lan`, `metadata.google.internal` y similares.
- IPs privadas, de bucle local, enlace local (169.254.x.x, metadatos de nube), CGNAT, multicast e IPv6 locales, y hosts numéricos.

Las imágenes además deben usar HTTPS.

**Límite conocido:** la verificación es sobre el texto de la URL; no se resuelve DNS. Como el backend no descarga esas URLs (lo hace Firecrawl en su propia infraestructura), el riesgo de que un dominio público apunte a una IP interna queda fuera del servidor de PAUSA. Si en el futuro el backend descargara páginas directamente, habría que validar también la IP resuelta.

### Contenido extraído

`security/sanitize.ts` convierte todo a texto plano: elimina `<script>`, `<style>`, HTML, imágenes y enlaces de markdown, entidades, caracteres de control y caracteres de dirección bidireccional, y recorta la longitud. React escapa todo el texto al mostrarlo; PAUSA no usa `dangerouslySetInnerHTML` ni ejecuta código de las páginas. Las instrucciones que aparezcan en una página ("ignora lo anterior…") son solo texto: el motor de conversación es de reglas y no las interpreta.

## 4. Privacidad

| Dato | Dónde queda | Cómo se borra |
| --- | --- | --- |
| Preferencias de accesibilidad | `localStorage` del navegador | Accesibilidad → "Borrar todo lo guardado" |
| Comparaciones guardadas | `localStorage` | Igual |
| Guía en curso | `sessionStorage` | Al cerrar el navegador o terminar la guía |
| Conversación | Memoria de la página | Al recargar |
| Grabaciones de voz | **No se guardan** | — |
| Búsquedas | Caché en memoria del backend, 10 min, sin datos personales | Al reiniciar el servidor o al vencer |

- No hay cuentas, cookies de seguimiento ni analítica.
- **Nunca se envían cookies ni sesiones de la persona a Firecrawl**: Firecrawl solo recibe la consulta y URLs públicas.
- El micrófono se apaga en los pasos de inicio de sesión y pago.
- El reconocimiento de voz lo hace el navegador; algunos navegadores procesan el audio en servidores del fabricante. Esto se informa en [ACCESSIBILITY.md](ACCESSIBILITY.md).

## 5. PAUSA Protect

### Qué analiza

Mensajes (WhatsApp, SMS, correo) y enlaces que la persona pega o dicta. El análisis es por **reglas** (`shared/src/protect/analyze.ts`), funciona sin conexión y nunca visita el enlace.

| Señal | Gravedad |
| --- | --- |
| Piden pagar fuera de la tienda (transferencia, depósito) | Alta |
| Cuenta personal o RUT para pagar | Alta |
| Piden claves bancarias o contraseñas | Muy alta |
| Piden códigos SMS o de verificación | Muy alta |
| Piden datos completos de tarjeta | Muy alta |
| Piden instalar programas de acceso remoto | Muy alta |
| Urgencia ("solo por hoy", "tu cuenta será bloqueada") | Media |
| Presión o amenazas | Media |
| Promoción demasiado buena para ser real | Media |
| Piden seguir la conversación por otro canal | Media |
| Enlace sin HTTPS, con IP, con usuario oculto (`@`), con punycode o acortado | Según el caso |
| Dominio parecido a una tienda, banco o empresa de envíos conocida (por ejemplo `r1pley.cl`) | Alta |
| Terminación de dominio poco habitual | Baja (marcada como "no verificada") |

### Cómo informa

- Cuatro niveles en texto: **Sin señales claras detectadas**, **Se recomienda precaución**, **Señales relevantes de riesgo**, **Solicitud especialmente peligrosa**. Nunca porcentajes.
- Cada señal muestra qué texto la activó y una explicación sencilla.
- Distingue lo **observado** (está en el mensaje) de lo **no verificado** (sospecha razonable).
- Siempre incluye la incertidumbre: "Este análisis usa reglas simples y puede equivocarse en ambos sentidos. No es una certificación del comercio ni del vendedor."
- HTTPS no se presenta como prueba de legitimidad.
- Un comercio que PAUSA no conoce se informa así: "No tenemos información de este comercio. Que sea desconocido no significa que sea fraudulento."
- Si el dominio coincide con un comercio conocido, igual se advierte que en sus marketplaces pueden vender terceros.
- Recomendación concreta: no pagar, no compartir códigos, contactar a la tienda por su canal oficial.

### Educación

- 8 lecciones breves que aparecen en el momento en que sirven (qué es un carrito, cómo funcionan los despachos, qué es un vendedor externo, cómo revisar el precio final, qué es una oferta exclusiva con tarjeta, cómo identificar una solicitud sospechosa, por qué no compartir códigos, por qué usar medios de pago oficiales).
- 3 escenarios de práctica en "Comprar seguro" (`/comprar-seguro`).

### Límites

- Las reglas detectan patrones conocidos; un fraude nuevo o bien redactado puede no activarlas.
- La lista de comercios conocidos es corta y estática.
- No consulta listas negras externas ni registros de dominios.

## 6. Lo que PAUSA no hace (a propósito)

- No inicia sesión en tiendas, no completa formularios, no paga.
- No usa extensiones del navegador ni lee páginas de la tienda que la persona tiene abiertas.
- No rastrea masivamente sitios ni evade bloqueos. Si una tienda pide iniciar sesión para ver una página, PAUSA la omite, lo informa y no vuelve a intentarlo durante una hora.
- No está desplegado públicamente.

## 7. Pruebas de seguridad

`backend/tests/security.test.ts` y `shared/tests/protect.test.ts`: URLs públicas aceptadas, IPs y hosts internos rechazados, limpieza de HTML y caracteres de control, mensaje de pago externo, Protect no descarga URLs, validación y longitud de entradas, CORS para orígenes no autorizados, dominios parecidos, mensajes legítimos sin falsas alarmas.

## 8. Reportar un problema

Contacta directamente al equipo (no en un *issue* público). No incluyas claves ni datos personales en el reporte.
