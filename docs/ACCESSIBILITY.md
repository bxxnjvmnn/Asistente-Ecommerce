# PAUSA Access y PAUSA Voice — Accesibilidad

> PAUSA se diseñó siguiendo criterios de WCAG 2.2, pero **no ha pasado una auditoría de accesibilidad** ni pruebas con lectores de pantalla. No declaramos cumplimiento de WCAG.

## 1. Perfiles combinables

El inicio es intencionalmente simple: solo el buscador y los menús. En **Accesibilidad** (`/accesibilidad`, menú superior), PAUSA pregunta "¿Cómo prefieres utilizar PAUSA?". Los perfiles se pueden combinar y luego ajustar uno por uno.

| Perfil | Qué activa |
| --- | --- |
| Ver con mayor facilidad | Texto 125 %, alto contraste, botones grandes, lectura en voz alta, fuente legible |
| Comprender mejor las instrucciones | Lenguaje sencillo, una instrucción a la vez, menos opciones, repetir instrucciones, ejemplos breves |
| Utilizar sin escuchar | Transcripciones, alertas visuales, sin lectura en voz alta |
| Utilizar sin escribir demasiado | Búsqueda por voz, botones de respuesta rápida, atajos de teclado |
| Recibir acompañamiento paso a paso | Pasos en orden, progreso, confirmaciones, opción de volver |

Las preferencias se guardan solo en el navegador (`localStorage`) y se borran con **"Borrar todo lo guardado"**.

## 2. Qué hace cada ajuste

| Ajuste | Efecto real en la interfaz |
| --- | --- |
| Tamaño de texto (Normal / Grande / Muy grande) | Escala todo el sitio a 100 %, 125 % o 150 % (todo el diseño está en `rem`) |
| Alto contraste | Negro, blanco y amarillo; bordes de 2 px; foco de 4 px con halo amarillo |
| Fuente legible | Atkinson Hyperlegible |
| Botones grandes | Objetivos táctiles de 56 px (48 px por defecto) |
| Menos movimiento | Elimina animaciones y transiciones (también respeta `prefers-reduced-motion` del sistema) |
| Lectura en voz alta | PAUSA lee sus respuestas y los productos |
| Velocidad y voz | Velocidad de lectura y elección de voz en español |
| Lenguaje sencillo | Respuestas y explicaciones más cortas |
| Menos opciones | 2 recomendaciones en vez de 3 |
| Una instrucción a la vez / repetir / paso a paso / confirmaciones | Comportamiento de la guía de compra |
| Ejemplos breves | Ejemplos en las lecciones de seguridad |
| Transcripciones | Conversación escrita visible |
| Alertas visuales | Destello en pantalla además del anuncio, para advertencias y resultados |
| Búsqueda por voz | Muestra el botón de micrófono |
| Botones de respuesta rápida | Sugerencias como "¿Cuál es más económica?" |
| Atajos de teclado | `/` buscador · `Alt+1…5` secciones · `Esc` cierra diálogos |

## 3. Bases que aplican siempre

- Texto base de 17 px, interlineado 1.6, botones de al menos 48 × 48 px.
- **Foco siempre visible** (contorno de 3 px + halo blanco).
- **Enlace "Saltar al contenido"** como primer elemento enfocable; al cambiar de página el foco va al contenido principal.
- Estructura semántica: `header`, `nav`, `main`, `footer`, un `h1` por página, listas reales.
- Diálogos nativos (`<dialog>`) con foco atrapado y retorno al botón que los abrió.
- La conversación es un `role="log"`; los estados de búsqueda y los anuncios usan regiones `aria-live` (corteses) y alertas para riesgos.
- Ningún dato se comunica solo por color: los niveles de riesgo y la verificación siempre tienen texto.
- Íconos decorativos con `aria-hidden`; botones con nombre accesible.
- Idioma de la página `es-CL`.
- Los precios se leen de forma natural ("189 mil 990 pesos" en vez de "$189.990").
- Sin límites de tiempo ni carruseles automáticos.
- Diseño adaptable a celular (sin desplazamiento horizontal: verificado con Playwright en un Pixel 7 emulado).

## 4. PAUSA Voice

Usa la **Web Speech API del navegador**, sin servicios externos de voz (ElevenLabs no está instalado).

- **Dictado:** `SpeechRecognition` / `webkitSpeechRecognition` con `lang = 'es-CL'`. Funciona mejor en Chrome y Edge de escritorio. Algunos navegadores envían el audio a los servidores del fabricante para reconocerlo; PAUSA no lo guarda.
- **Lectura:** `speechSynthesis`, eligiendo primero una voz `es-CL`, luego otras voces latinoamericanas y luego cualquier español.
- Mientras PAUSA habla, el micrófono se detiene para no escucharse a sí misma.
- **El micrófono se apaga automáticamente** en los pasos de inicio de sesión y pago, y en las situaciones sensibles de la guía.
- Si el navegador no tiene reconocimiento de voz, el botón aparece deshabilitado con una explicación y se puede escribir.
- Mensajes claros para permisos denegados, silencio, falta de red o idioma no soportado.
- Botón "Repetir" para volver a escuchar la última respuesta.
- PAUSA no guarda grabaciones ni conversaciones.

### 4.1 Diagnóstico del error "network" (2026-12-03)

**Síntoma reportado en una prueba manual:** al usar el micrófono aparecía "El reconocimiento de voz necesita conexión a internet y no pudo conectarse", con internet funcionando.

**Pruebas realizadas** (`npm run check:voice`): navegadores reales instalados en el equipo y audio real. El audio fue un WAV en español generado con `say`, entregado como micrófono del navegador o reproducido por los parlantes hacia el micrófono real. No se simuló la API.

| Navegador | Resultado |
| --- | --- |
| **Brave 1.99 (Chromium 157)** | Reproduce el error exacto: `error=network` a los ~420–470 ms de `start`, **sin enviar audio**, con internet funcionando. Brave expone `webkitSpeechRecognition` pero no incluye el servicio de reconocimiento ([brave-browser#2802](https://github.com/brave/brave-browser/issues/2802)). Además, `SpeechRecognition.available()` responde "available" en la nube, lo que no es cierto. |
| **Google Chrome 158** | Nunca devolvió `network` en 9 ejecuciones: automatizada, Chrome abierto como usuario, micrófono simulado y micrófono real. Detecta voz (`speechstart`/`speechend`) y termina sin error. **La transcripción llegó vacía en todas las pruebas automatizadas**, también con el motor local. Por eso no se puede afirmar que transcriba bien. Falta la prueba con una persona hablando ([VALIDACION_MANUAL.md](VALIDACION_MANUAL.md#12-consentimiento-y-revocación-del-micrófono)). |

Otras comprobaciones:

- `www.google.com` responde.
- No hay proxy configurado.
- `localhost` es un contexto seguro.
- El permiso del micrófono está concedido.
- El reconocimiento solo se crea con un clic, nunca en efectos de React, así que `StrictMode` no lo duplica.

**Causa: no confirmada.** Todavía no se sabe en qué navegador ocurrió el error original. Brave reproduce exactamente ese error y Chrome no lo produjo en las pruebas automatizadas, pero eso no prueba que el error haya ocurrido en Brave. Hay que registrar el navegador y su versión cuando vuelva a aparecer y repetir `npm run check:voice -- <navegador> …`. Mientras tanto, PAUSA trata Brave como navegador sin dictado, y en cualquier navegador el error ofrece «Intentar de nuevo» y la búsqueda escrita.

**Errores propios corregidos:**

- El mensaje afirmaba que faltaba internet. Ahora dice que no se pudo conectar con el servicio de reconocimiento del navegador y ofrece **"Intentar de nuevo"**, sin quitar la caja de texto.
- El evento `end` tardío de una escucha anterior apagaba el indicador de la escucha nueva y perdía su referencia (no se podía detener). Ahora cada manejador ignora las instancias anteriores.
- Brave se detecta con `navigator.brave`, su identificación pública. El micrófono aparece deshabilitado con una explicación visible, sin pasar por el consentimiento para luego fallar.
- El código de error del navegador queda en la consola (`[voz] error del reconocimiento: network`) para diagnosticar.

**Reconocimiento local (`processLocally`), investigado y no activado:**

- Chrome 158 tiene `SpeechRecognition.available()`, `install()` y `processLocally` ([MDN](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally)).
- es-CL aparece como "downloadable". `install({ langs: ['es-CL'], processLocally: true })` lo instaló sin problemas en un perfil temporal.
- Sin el paquete, el motor local responde `language-not-supported` y **no emite `end`**. PAUSA ya lo trata como error.
- En Brave el reconocimiento local aparece como "unavailable".
- Como la transcripción local tampoco se pudo verificar y Brave no la ofrece, no se activa. Queda como opción futura para Chrome, siempre opcional y no como requisito.

### 4.2 Botón "Ayuda por voz" (2026-12-03)

Para personas con baja visión que no usan un lector de pantalla. Está arriba a la derecha en todas las páginas ("¿Te cuesta leer la pantalla? **Ayuda por voz**"), con `aria-pressed` y el estado escrito ("Sí"/"No"), no solo con color.

Al activarla (con el mouse, el dedo o el teclado), PAUSA lo confirma en voz alta y desde ese momento lee:

- las respuestas del asistente y la recomendación final (opción 1 con nombre, precio y tienda);
- el **título y la descripción de cada página** al abrirla (solo lo que está escrito en la página);
- las **alertas visibles** y los avisos breves ("Agregado a la comparación", resultado de "Comprar seguro");
- en el modo exploración, cuántos productos encontró;
- cada paso de la guía de compra;
- el **nombre y el tipo de cada control al llegar con la tecla Tab** ("Comparaciones, enlace"; "Letra más grande, casilla, desactivado"). Con el mouse no lee, para no interrumpir, y tampoco mientras la persona dicta. Esto no cambia lo que repite el botón "Repetir".

Usa la voz del navegador (`speechSynthesis`): sin servicios de pago y sin grabar nada. Activarla enciende las preferencias existentes "Leer respuestas en voz alta" y "Repetir instrucciones"; desactivarla las apaga. Si el navegador no puede hablar, lo dice y no se activa.

**Límites:** no reemplaza a un lector de pantalla y no lee el contenido de las tiendas reales (otra pestaña). Si la persona usa VoiceOver, NVDA o TalkBack, no necesita activarla: se oirían las dos voces. Código: `frontend/src/features/voice/voiceHelp.ts` y `VoiceHelpButton.tsx`.

**Dos funciones distintas, con nombres distintos** (2026-12-03):

| | Ayuda por voz | Buscar hablando |
| --- | --- | --- |
| Qué hace | **Síntesis de voz:** PAUSA lee en voz alta | **Reconocimiento de voz:** la persona dicta |
| Micrófono | No lo usa | Sí, con consentimiento previo |
| Dónde | Botón arriba a la derecha; en Accesibilidad, "Ayuda por voz: leer en voz alta" | Botón "Buscar hablando (micrófono)" junto al buscador |
| Si el navegador no la tiene | Lo dice y no se activa | El botón queda deshabilitado con la explicación; se puede escribir |

Son independientes: si el reconocimiento falla (por ejemplo, `network`), la lectura en voz alta y la búsqueda escrita siguen funcionando (prueba en `voiceHelp.test.tsx`).

**Sin repeticiones ni interrupciones excesivas** (`speech.ts`):

- Lo que la persona pide (Tab sobre un control, "Escuchar", "Repetir") se lee **de inmediato** y descarta los avisos pendientes.
- Los avisos automáticos (resultados, "Terminé de revisar las tiendas", alertas) **esperan** a que termine la lectura en curso, en una cola de 2 como máximo; si hay más, se descartan los más antiguos.
- El mismo aviso no se repite si se leyó en los últimos 4 s.
- Un aviso automático no corta un dictado en curso: queda escrito y se puede oír con "Repetir".
- Una búsqueda habla tres veces como máximo: al empezar ("Busco…"), al recomendar y al terminar las tiendas que faltaban (solo si recomendó antes; incluye el aviso de alternativas nuevas). No anuncia cada tienda ni cada ficha.

**Con VoiceOver:** al activar la ayuda, PAUSA advierte que con un lector de pantalla no hace falta. La ayuda por voz no cambia las regiones vivas (`aria-live`) que usa el lector, pero si ambas están activas se oirán dos voces: PAUSA no puede saber si hay un lector de pantalla abierto. Sin probar con VoiceOver real (§6).

### Lo que entiende la conversación

El motor es de reglas (no un modelo de lenguaje). Entiende, entre otras cosas:

- "Busco una lavadora fácil de usar", "un hervidor con apagado automático".
- Presupuestos en español chileno: "200 lucas", "doscientos mil", "un millón y medio", "$150.000", "300k".
- Con resultados: "¿cuál es más económica?", "¿cuál es más fácil de usar?", "¿la primera tiene wifi?", "quiero la segunda", "compáralas", "léeme las opciones", "mostrar más alternativas", "y si tengo 400 lucas".
- Durante la guía: "ya lo hice", "siguiente", "volver", "repite", "no encuentro el botón", "me aparece otra cosa".

## 5. Pruebas realizadas

| Prueba | Herramienta | Resultado |
| --- | --- | --- |
| Navegación por teclado: enlace de salto, foco visible, Tab hasta el buscador | Playwright (Chrome) | Pasa |
| Alto contraste y texto grande se aplican | Playwright (Chrome) | Pasa |
| Sin desplazamiento horizontal en celular | Playwright (Pixel 7 emulado) | Pasa |
| Nombres accesibles, roles y diálogos de los componentes principales | Testing Library (consultas por rol) | Pasa |
| Micrófono deshabilitado con alternativa escrita si no hay reconocimiento | Testing Library | Pasa |
| Paso sensible apaga el micrófono | Testing Library | Pasa |
| **axe-core** (reglas WCAG 2.0/2.1/2.2 A y AA) en inicio, resultados, diálogo "Comprar con ayuda", exploración, comparación, comprar seguro, accesibilidad, guía y VITRINA+ (carro y ficha), **en vista estándar y con alto contraste + texto muy grande** | `e2e/accesibilidad.spec.ts` (Playwright + @axe-core/playwright) | Pasa, sin infracciones de ninguna gravedad (2026-12-02). Antes de corregir encontró 2 problemas reales: el enlace del logo tenía un nombre accesible que no incluía su texto visible, y el carro vacío de VITRINA+ no tenía título principal. |
| Las adaptaciones cambian la interfaz de verdad: "Muy grande" aumenta el texto ≥ 1,4×, alto contraste cambia los colores, y ambos se mantienen al recargar | Playwright | Pasa |
| Recorrido completo con teclado: enlace de salto, búsqueda, abrir "Comprar con ayuda", el foco **queda dentro del diálogo** al tabular, Escape lo cierra y el foco vuelve al botón, foco visible | Playwright | Pasa, tras corregir: Chrome dejaba salir el foco del diálogo hacia la barra del navegador |
| Navegador sin reconocimiento de voz: botón de micrófono deshabilitado con nombre que lo explica, búsqueda escrita completa, respuestas de PAUSA escritas en la conversación (transcripción), región `aria-live` presente | Playwright | Pasa |
| axe-core también en `/privacidad` y en el **diálogo de consentimiento de voz** (además, el diálogo se cierra con Escape y el foco vuelve al micrófono) | `e2e/accesibilidad.spec.ts` | Pasa (2026-12-02) |
| **Reducir movimiento:** con la preferencia del sistema (`prefers-reduced-motion`) y con el interruptor de PAUSA, las transiciones de los botones quedan en ~0 s | Playwright | Pasa |
| Estado de verificación de cada producto escrito en la tarjeta (no solo con color); conversación con `role="log"` y regiones `aria-live="polite"` | Playwright | Pasa |
| Celular (Pixel 7): menú secundario plegable con `aria-expanded`, modos asistido/exploración visibles, sin desbordes con texto "Muy grande" | Playwright | Pasa |
| **Ayuda por voz:** el botón se alcanza con Tab, se activa con Enter (`aria-pressed`), confirma en voz alta, lee el nombre del siguiente control y el título y la descripción de la página al cambiar de modo | Playwright en Chrome, registrando el texto enviado a `speechSynthesis` (sin comprobar el audio) | Pasa (2026-12-03) |
| Ayuda por voz: activar y desactivar, páginas, alertas, controles con su estado, navegador sin voz | Testing Library con síntesis simulada (`voiceHelp.test.tsx`, 8 pruebas) | Pasa (2026-12-03) |
| Estado de la búsqueda: texto real por tienda ("Revisé 3 de 5 páginas de tiendas. Llevo 12 productos"), en región `aria-live="polite"`; la voz avisa los primeros resultados solo si la persona activó la lectura en voz alta | Revisión de código y prueba real con Firecrawl | Implementado; sin prueba con lector de pantalla |

## 6. Protocolo manual con VoiceOver (preparado, **no ejecutado**)

La versión con casillas para registrar resultados está en [VALIDACION_MANUAL.md](VALIDACION_MANUAL.md#10-voiceover-en-macos).

Para macOS con Safari o Chrome. Activar VoiceOver con ⌘ + F5. Anotar en cada paso: qué se anunció, si fue comprensible y si hubo que adivinar.

1. **Inicio:** con VO + U → Puntos de referencia, deben aparecer "Modalidad", "Principal" (o el botón "Menú"), el contenido principal y el pie. Usar el enlace "Saltar al contenido".
2. **Modo asistido:** escribir "televisor hasta 200 mil" y Enter. Debe anunciarse el avance ("Revisé…") sin mover el foco, y después la respuesta de PAUSA en el registro de la conversación.
3. **Tarjetas:** con VO + Comando + H, recorrer los encabezados de los productos. Cada tarjeta debe leer el nombre, el precio, el estado de la verificación en texto y los botones con nombres distintos.
4. **Comprar con ayuda:** abrir el diálogo. El foco debe quedar dentro y leerse el título. Escape lo cierra y el foco vuelve al botón.
5. **Consentimiento de voz:** presionar el micrófono por primera vez. Debe leerse el diálogo completo, y "Ahora no" debe volver al micrófono.
6. **Guía:** activar la guía dentro de PAUSA. Debe leerse el paso, las casillas de confirmación y que "Ya lo hice" está deshabilitado hasta marcarlas. Repetir en la ventana flotante (Chrome): comprobar si VoiceOver entra a la ventana PiP (no verificado).
7. **Exploración:** usar los filtros y el orden con el teclado. El cambio en el número de resultados debe anunciarse.
8. **Accesibilidad:** los interruptores deben anunciar "activado" o "desactivado".

Repetir con iOS (Safari, gestos) y con el texto ampliado del sistema.

## 7. Pendiente (no realizado)

- Pruebas con **NVDA** (Windows), **VoiceOver** (macOS/iOS: protocolo en la sección 6, no ejecutado) y **TalkBack** (Android).
- Revisión manual de contraste de cada combinación (axe solo revisa lo que está en pantalla en cada prueba; no cubre estados como el foco sobre cada botón ni todas las alertas).
- axe-core detecta alrededor de un tercio de los problemas de accesibilidad: que pase **no** significa que la interfaz sea accesible.
- Ampliación del sistema al 200–400 % y modo de alto contraste de Windows.
- Control por voz del sistema (Voice Control, Voice Access).
- **Pruebas con personas mayores y personas con discapacidad** (ver [MEDICION_IMPACTO.md](MEDICION_IMPACTO.md)).
- Auditoría WCAG 2.2 por especialistas.
