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
| Límites por IP | 120 solicitudes/min a la API; 12 búsquedas reales/min (las de demostración no cuentan); 24 confirmaciones de precio/min |
| Errores | Mensajes en lenguaje claro, sin trazas ni detalles internos |

### No es un proxy

El backend **no descarga URLs arbitrarias**. Las únicas llamadas salientes van a la API de Firecrawl. `POST /api/protect/analyze` analiza un enlace como texto, sin visitarlo (hay una prueba que lo verifica con una dirección interna).

`POST /api/products/verify-price` (confirmar el precio en la ficha) sí pide a Firecrawl una URL, pero solo si cumple **todo** esto: `https`, dominio de un comercio del registro (`shared/src/merchants.ts`), ruta de ficha de producto, y pasa la validación SSRF de abajo. Del resultado se leen solo precios y disponibilidad de los datos estructurados; el HTML nunca vuelve al navegador. Hay pruebas que rechazan un comercio desconocido, una ruta que no es ficha, `http` y una IP interna sin llamar a Firecrawl.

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
- **Consentimiento de voz informado:** la primera vez que se presiona el micrófono, un diálogo explica que el navegador procesa el audio (y puede enviarlo a su fabricante), que PAUSA no guarda grabaciones y que siempre se puede escribir. Se puede revocar en Accesibilidad. Sin aceptar, no se activa el micrófono.
- **Página de privacidad** (`/privacidad`, enlazada en el pie de página): qué datos se usan, dónde quedan, qué proveedores participan y cómo borrarlos.
- PAUSA no pide ni recibe datos de pago, contraseñas, PIN, códigos SMS, RUT ni credenciales de comercios. Las herramientas del asistente no tienen ninguna acción de pago.

### Retención de datos de los proveedores (revisado el 2026-12-02)

| Proveedor | Qué recibe de PAUSA | Retención | Qué falta |
| --- | --- | --- | --- |
| Firecrawl | Consultas de productos y URLs públicas de tiendas. Nunca datos de la persona. | La "retención cero" es una opción de su plan Enterprise, activada por solicitud. Con el plan actual puede conservar URLs y resultados según sus términos. | Revisar sus términos y DPA antes de un uso real. |
| ElevenLabs (módulo del otro integrante; **no instalado en esta rama**) | Voz y texto de la conversación, y lo que devuelvan las herramientas. | Cada agente tiene en su configuración de privacidad un periodo de retención de conversaciones y una opción para **no guardar el audio**. El "Zero Retention Mode" es solo para clientes Enterprise. | Al crear el agente: retención mínima, audio sin guardar, y avisar a la persona que la voz se procesa en ElevenLabs. Confirmar qué permite el plan del equipo. |
| Navegador (Web Speech API) | Audio del micrófono, solo mientras se presiona el botón. | Depende del fabricante del navegador (Chrome puede procesarlo en servidores de Google). | Se informa en la pantalla de inicio y en ACCESSIBILITY.md. |

Fuentes: [Firecrawl, Zero Data Retention](https://www.firecrawl.dev/blog/zero-data-retention) · [ElevenLabs, retención en Agents](https://elevenlabs.io/docs/eleven-agents/customization/privacy/retention) · [ElevenLabs, Zero Retention Mode](https://elevenlabs.io/docs/eleven-api/resources/zero-retention-mode). Son documentos de los proveedores, leídos a través de un buscador; verificar las condiciones vigentes en sus paneles antes de publicar.
- El reconocimiento de voz lo hace el navegador; algunos navegadores procesan el audio en servidores del fabricante. Esto se informa en [ACCESSIBILITY.md](ACCESSIBILITY.md).

### Ley 21.719 (protección de datos personales, Chile) — revisión preliminar, no legal

Esta es una revisión técnica del equipo, **no una revisión legal**. PAUSA **no afirma cumplir** la ley.

- La Ley 21.719 reemplaza a la Ley 19.628 y crea la Agencia de Protección de Datos Personales. Contempla multas de hasta 20.000 UTM en las infracciones gravísimas ([BCN](https://www.bcn.cl/balance-legislativo/detalle/ficha_LEY_21719_2024-12-13)).
- **Fecha de entrada en vigencia: las fuentes no coinciden.** La fecha original era el 1 de diciembre de 2026. Una fuente de noviembre de 2026 indica que una ley posterior la postergó al 15 de octubre de 2027 ([Cuatrecasas](https://www.cuatrecasas.com/es/latam/propiedad-intelectual/art/ley-posterga-proteccion-datos-personales)). **Verificar en bcn.cl / leychile.cl antes de cualquier uso con personas reales.**
- Lo que PAUSA ya hace y que se relaciona con los principios de la ley:
  - minimización (sin cuentas, sin datos de identificación, sin analítica);
  - información al titular (página de privacidad y consentimiento de voz);
  - alternativa sin voz;
  - datos guardados solo en el navegador y borrables;
  - proveedores identificados.
- **Falta, antes de un piloto con personas reales:**
  1. revisión por un abogado;
  2. definir quién es el responsable del tratamiento y su contacto;
  3. contratos o DPA con Firecrawl y, después, con ElevenLabs (transferencia internacional);
  4. registro de actividades de tratamiento;
  5. procedimiento para ejercer derechos;
  6. consentimiento específico para las pruebas con usuarios ([MEDICION_IMPACTO.md](MEDICION_IMPACTO.md)).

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

### Antes de abrir una tienda

El diálogo "Comprar con ayuda" revisa el destino (`shared/src/protect/destination.ts`) antes de ofrecer el botón "Abrir tienda":

- **Dominio oficial del comercio** que se eligió: muestra el dominio que debe verse en la barra de direcciones ("falabella.com").
- **Otro comercio** distinto del indicado, **sin https**, o **comercio que PAUSA no conoce** (sin acusar fraude): advertencia; para continuar hay que presionar "Leí la advertencia y quiero continuar".
- **Dominio que imita una marca**, enlace con "@" que esconde el destino o enlace inválido: PAUSA **no ofrece abrirlo** y sugiere escribir la dirección de la tienda.
- Siempre: recomendaciones básicas (pagar solo en la página de pago de la tienda, no transferir a cuentas personales, PAUSA nunca pide contraseñas, PIN ni códigos SMS, desconfiar de la urgencia).

No certifica a la tienda ni al vendedor, y lo dice.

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

`backend/tests/security.test.ts`, `backend/tests/listing.test.ts` (confirmar precio sin funcionar como proxy) y `shared/tests/protect.test.ts` (incluye la revisión del destino): URLs públicas aceptadas, IPs y hosts internos rechazados, limpieza de HTML y caracteres de control, mensaje de pago externo, Protect no descarga URLs, validación y longitud de entradas, CORS para orígenes no autorizados, dominios parecidos, mensajes legítimos sin falsas alarmas.

## 8. Reportar un problema

Contacta directamente al equipo (no en un *issue* público). No incluyas claves ni datos personales en el reporte.
