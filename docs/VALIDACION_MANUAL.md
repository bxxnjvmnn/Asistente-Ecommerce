# VALIDACIÓN MANUAL — Pruebas para hacer en persona

> Para quien prueba PAUSA a mano. Preparado el 2026-12-02.
>
> **Ninguna de estas pruebas manuales se ha realizado todavía.** Las casillas están vacías a propósito. Marca solo lo que veas tú: ✅ funciona, ❌ falla (anota qué pasó), ⚠️ funciona con observaciones.
>
> Lo que sí se probó de forma automatizada está en [README.md](../README.md#estado-de-las-pruebas-2026-12-02). No reemplaza estas pruebas.

## 0. Preparación (una vez)

1. Usa Google Chrome de escritorio actualizado (macOS). Revisa la versión en `chrome://settings/help` y anótala.
2. En la carpeta del proyecto:

   ```bash
   npm install
   npm run dev
   ```

   Espera a que aparezcan `http://localhost:5173` y la API en el puerto 3001.
3. **Para las pruebas con tiendas reales**, edita `backend/.env`:
   - cambia `DEMO_MODE=true` por `DEMO_MODE=false`;
   - deja `FIRECRAWL_API_KEY` como está, sin copiarla en ningún otro lugar;
   - detén (`Ctrl + C`) y vuelve a ejecutar `npm run dev`.
4. Abre <http://127.0.0.1:3001/api/health>. Con tiendas reales debe decir `"firecrawlConfigured":true` y `"demoMode":false`. **No debe aparecer la clave.**
5. Abre <http://localhost:5173>. En **Accesibilidad**, presiona **"Borrar todo lo guardado"** para empezar limpio.
6. Créditos: cada búsqueda real nueva usa ≈7 créditos de Firecrawl, más hasta 3 de la verificación automática. Repetir la misma búsqueda dentro de 10 minutos no consume créditos.

Al terminar las pruebas reales, vuelve a poner `DEMO_MODE=true` si quieres que la presentación arranque en demostración.

---

## 1. Búsqueda real mediante Firecrawl

1. En Inicio, en el selector de fuente, elige **"Tiendas reales"**.
2. En "Escribe lo que necesitas", escribe `microondas hasta 100 mil` y presiona Enter.
3. Observa durante la búsqueda (puede tardar de 30 a 60 segundos).

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 1.1 | Aparece el estado por tienda ("revisando…", productos encontrados, tiempo en segundos) mientras busca | ☐ |
| 1.2 | Los primeros productos aparecen **antes** de que terminen todas las tiendas | ☐ |
| 1.3 | Cada tarjeta muestra la tienda real, el precio y "Consultado" con fecha y hora | ☐ |
| 1.4 | Si una tienda falla o pide iniciar sesión, se informa y los demás resultados se mantienen | ☐ |
| 1.5 | No aparece la franja de "Modo demostración" ni productos ficticios | ☐ |
| 1.6 | Repetir la misma búsqueda: responde casi al instante (caché) | ☐ |

Anota el tiempo hasta el primer producto y el total.

## 2. Verificación automática de precios

Continúa con los resultados de la prueba 1.

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 2.1 | Aparece "Revisando la ficha de las mejores opciones en cada tienda (X de Y listas). Puedes ver los resultados mientras tanto." y puedes usar la página durante la revisión | ☐ |
| 2.2 | Al terminar dice "Revisé N fichas de tiendas…" | ☐ |
| 2.3 | Las 3 primeras tarjetas tienen un estado escrito: "Precio confirmado en la ficha", "Precio actualizado desde la ficha", "Pendiente de confirmación" u otro | ☐ |
| 2.4 | En una tarjeta, **"Comprar con ayuda de PAUSA"** → abre **"Qué revisé en la ficha"**: muestra los 8 datos (Nombre, Modelo, Variante, Precio normal, Precio con condición, Disponibilidad, Vendedor, Enlace original) | ☐ |
| 2.5 | Abre el enlace de la tienda de un producto "confirmado" y compara el precio a mano. Anota si coincide | ☐ |
| 2.6 | Si alguno dice "Precio actualizado", la tarjeta muestra el precio de la ficha y la explicación con ambos precios | ☐ |
| 2.7 | En Exploración, el filtro "Solo con precio confirmado" deja solo los confirmados | ☐ |

## 3. Comparación del mismo producto entre tiendas

1. Busca `microondas Mademsa MM20FBM` (en las pruebas reales del 2026-12-02 apareció en Ripley, Easy y Hites; puede haber cambiado).
2. En una tarjeta, presiona **"Ver detalles"**.

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 3.1 | Aparece la sección "El mismo producto en otras tiendas" con precio y diferencia ("$X menos que en…") | ☐ |
| 3.2 | Dice en qué coinciden (por ejemplo, el código de modelo) | ☐ |
| 3.3 | No agrupa productos distintos (otro color, capacidad o modelo) | ☐ |
| 3.4 | En Exploración, la tabla agrupada por producto muestra Tienda / Precio / Despacho | ☐ |
| 3.5 | Botón **"Comparar"** en 2 o 3 tarjetas → página Comparaciones con los productos lado a lado | ☐ |

## 4. Recomendaciones según presupuesto

1. En Inicio (modo asistido), escribe `necesito una lavadora fácil de usar` y Enter.
2. Cuando pregunte el presupuesto, responde `hasta 300 lucas`.

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 4.1 | Hace **una pregunta a la vez** (primero el presupuesto) | ☐ |
| 4.2 | Muestra **3 alternativas como máximo**, todas dentro de $300.000 | ☐ |
| 4.3 | Cada una explica por qué se recomienda, en frases sencillas y con trato adulto | ☐ |
| 4.4 | Lo que la tienda no informa (despacho, facilidad de uso) aparece como no informado, sin inventarlo | ☐ |
| 4.5 | El costo total solo aparece si se conocen el precio y el despacho | ☐ |
| 4.6 | Antes de la recomendación final dice "Antes de recomendarte, estoy revisando en la ficha…" | ☐ |
| 4.7 | Escribe `y si tengo 400 lucas`: las alternativas se actualizan sin una búsqueda nueva | ☐ |

## 5. Apertura de una tienda real

1. En una recomendación real, presiona **"Comprar con ayuda de PAUSA"**.

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 5.1 | El diálogo muestra la revisión del dominio de destino, sin porcentajes ni sellos de "seguro" | ☐ |
| 5.2 | El paso **"2. Abrir tienda"** tiene un botón **"Abrir [nombre de la tienda]"** | ☐ |
| 5.3 | Al presionarlo, la ficha se abre en una **pestaña nueva** y PAUSA sigue abierta | ☐ |
| 5.4 | La dirección de la pestaña nueva es del dominio oficial de la tienda (anótalo) | ☐ |
| 5.5 | PAUSA **no** inicia sesión, no agrega al carro y no paga por ti. **No completes ninguna compra real** | ☐ |

## 6. Document Picture-in-Picture (ventana flotante)

Con el diálogo "Comprar con ayuda de PAUSA" abierto (sirve un producto real o de demostración):

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 6.1 | **"Activar mi asistente"** abre una ventana pequeña "PAUSA Guía" encima de las demás | ☐ |
| 6.2 | Después de **"Abrir [tienda]"**, la ventana sigue visible con la tienda al frente | ☐ |
| 6.3 | La ventana respeta tus preferencias (prueba con texto grande o alto contraste activado antes) | ☐ |
| 6.4 | Cerrar la ventana con su ✕: la guía vuelve dentro de PAUSA, en el mismo paso, con un aviso | ☐ |
| 6.5 | Volver a activarla: reabre en el mismo paso | ☐ |
| 6.6 | Cerrar la pestaña de PAUSA: la ventana flotante también se cierra (comportamiento esperado de Chrome) | ☐ |
| 6.7 | En Safari o Firefox: en vez de la ventana flotante ofrece "Activar guía en PAUSA" y "Abrir en ventana aparte" | ☐ |

## 7. Sincronización de la guía flotante

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 7.1 | "Ya lo hice" está deshabilitado hasta marcar las casillas de "Antes de seguir, confirma:" | ☐ |
| 7.2 | Al presionar "Ya lo hice" en la ventana flotante, la guía dentro de PAUSA (página `/guia`) muestra el mismo paso | ☐ |
| 7.3 | "Volver" en la ventana retrocede también en PAUSA | ☐ |
| 7.4 | Con "Abrir en ventana aparte": avanzar en esa ventana actualiza la pestaña de PAUSA | ☐ |
| 7.5 | Recargar la pestaña de PAUSA conserva el paso actual | ☐ |
| 7.6 | En los pasos de inicio de sesión y pago aparece "Micrófono apagado" | ☐ |

## 8. Ayuda contextual

En cualquier paso de la guía:

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 8.1 | **"No lo encuentro"** muestra otra explicación y los nombres que puede tener el botón; con tiendas no revisadas dice "Son nombres comunes; no los comprobamos en esta tienda." | ☐ |
| 8.2 | **"Me aparece otra cosa"** ofrece situaciones: "Me pide iniciar sesión", "Me aparece un precio diferente", "No hay disponibilidad", "No reconozco esta pantalla"… y cada una da una instrucción | ☐ |
| 8.3 | **"Preguntar"**: escribe `no encuentro el botón de pagar` y recibes una respuesta escrita | ☐ |
| 8.4 | **"Seguridad"**: pega `Te enviamos un código SMS, dáselo al ejecutivo para confirmar tu compra` y aparece una alerta | ☐ |
| 8.5 | **"Repetir"** vuelve a leer la instrucción (con voz activada) | ☐ |
| 8.6 | En ningún momento la guía dice que "ve" o "controla" la página de la tienda | ☐ |

## 9. Navegación mediante teclado

Sin tocar el mouse ni el trackpad:

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 9.1 | La primera Tab muestra **"Saltar al contenido"**; Enter lleva al contenido | ☐ |
| 9.2 | El foco siempre se ve (borde visible) en cada botón y enlace | ☐ |
| 9.3 | Buscar, abrir "Comprar con ayuda", recorrer el diálogo con Tab: el foco **no sale** del diálogo | ☐ |
| 9.4 | Escape cierra el diálogo y el foco vuelve al botón que lo abrió | ☐ |
| 9.5 | En Exploración se pueden usar todos los filtros y el orden con Tab, Espacio y flechas | ☐ |
| 9.6 | En la guía se marcan las casillas con Espacio y "Ya lo hice" se activa con Enter | ☐ |
| 9.7 | En Accesibilidad, los interruptores cambian con Espacio | ☐ |

## 10. VoiceOver en macOS

Activa VoiceOver con **⌘ + F5** (o Ajustes del Sistema → Accesibilidad → VoiceOver). VO = Control + Opción. Usa Chrome y repite en Safari si puedes.

| # | Qué hacer | Qué debería oírse | Resultado |
| --- | --- | --- | --- |
| 10.1 | VO + U → Puntos de referencia | "Modalidad", "Principal" (o el botón "Menú"), contenido principal, pie | ☐ |
| 10.2 | Escribe una búsqueda y Enter, sin mover el cursor de VoiceOver | Se anuncia el avance ("Revisé…") y luego la respuesta de PAUSA | ☐ |
| 10.3 | VO + Comando + H por las tarjetas | Nombre del producto; luego el precio, el estado de la verificación y botones con nombres distintos | ☐ |
| 10.4 | Abrir "Comprar con ayuda" | Se lee el título del diálogo; Escape lo cierra y vuelve al botón | ☐ |
| 10.5 | Micrófono por primera vez | Se lee "Antes de usar el micrófono" y sus puntos | ☐ |
| 10.6 | Guía dentro de PAUSA | Paso actual, casillas y "Ya lo hice" como deshabilitado hasta marcarlas | ☐ |
| 10.7 | Ventana flotante con VoiceOver | Anotar si VoiceOver puede entrar a la ventana y leerla (**no verificado nunca**) | ☐ |
| 10.8 | Accesibilidad → interruptores | "activado" / "desactivado" | ☐ |

Anota todo anuncio confuso, repetido o ausente.

## 11. Interacción completamente escrita

Con el micrófono sin usar (o con el permiso del navegador denegado):

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 11.1 | Búsqueda, presupuesto, "¿cuál es más económica?", "compáralas", "quiero la segunda" funcionan escribiendo | ☐ |
| 11.2 | Todas las respuestas de PAUSA quedan escritas en la conversación | ☐ |
| 11.3 | La guía completa (en demostración, hasta el pedido de práctica en VITRINA+) se puede hacer sin voz | ☐ |
| 11.4 | Con la lectura en voz alta apagada, no se oye nada y no falta información | ☐ |

## 12. Consentimiento y revocación del micrófono

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 12.1 | Primer clic en el micrófono: aparece **"Antes de usar el micrófono"** y el micrófono **no** se enciende todavía | ☐ |
| 12.2 | **"Prefiero escribir"**: se cierra, el micrófono sigue apagado y el foco vuelve al botón | ☐ |
| 12.3 | **"Entiendo, activar el micrófono"**: Chrome pide permiso; tras aceptarlo, dicta en español | ☐ |
| 12.3b | En **Brave**: el micrófono aparece deshabilitado y bajo el buscador se lee "Brave no ofrece el servicio de reconocimiento de voz…" | ☐ |
| 12.3c | Si aparece un error del servicio de voz: el aviso no dice que falte internet, ofrece "Intentar de nuevo" y la caja de texto sigue disponible | ☐ |
| 12.4 | Siguientes usos: ya no pregunta | ☐ |
| 12.5 | Accesibilidad → **"Permiso para usar el micrófono"** apagado → el micrófono vuelve a mostrar la explicación | ☐ |
| 12.6 | "Borrar todo lo guardado" también borra el permiso | ☐ |
| 12.7 | `/privacidad` explica qué pasa con la voz y que se puede revocar | ☐ |

## 13. Ayuda por voz (con parlantes o audífonos)

Hacerla con la voz real del navegador. Las pruebas automáticas solo comprueban el texto que PAUSA envía a la voz, no lo que se oye.

| # | Qué comprobar | Resultado |
| --- | --- | --- |
| 13.1 | Arriba a la derecha está **"Ayuda por voz · No"**. Al presionarlo cambia a "Sí" y se oye "Ayuda por voz activada…" en español | ☐ |
| 13.2 | Con la tecla Tab: se oye el nombre de cada botón o enlace ("Comparaciones, enlace") | ☐ |
| 13.3 | Al abrir **Comprar seguro**, se oye su título y su descripción | ☐ |
| 13.4 | Búsqueda en modo asistido ("necesito un televisor hasta 350 mil"): se oye "Ya encontré algunas opciones…" y luego la opción 1 con nombre, precio y tienda | ☐ |
| 13.5 | En modo exploración, al terminar la búsqueda se oye cuántos productos encontró | ☐ |
| 13.6 | El botón **"Escuchar"** de una tarjeta lee ese producto | ☐ |
| 13.7 | Al presionarlo de nuevo se oye "Ayuda por voz desactivada" y deja de leer | ☐ |
| 13.8 | Con VoiceOver activo: anotar si las dos voces se superponen | ☐ |

---

## 14. Búsqueda rápida, ampliada y resultados progresivos (Firecrawl real)

Requiere `FIRECRAWL_API_KEY` y `DEMO_MODE=false` en `backend/.env`. Consume créditos (≈ 6–10 por búsqueda).

1. Con "Rápida" seleccionado, buscar "lavadora". **Esperado:** primeros productos en pocos segundos con el título "(preliminares)" y el texto "Todavía estoy consultando…"; la recomendación llega antes de que terminen todas las tiendas, dice qué tiendas faltan y no presenta como confirmado un precio que no lo está.
2. Elegir la opción 2. Esperar el final. **Esperado:** "Terminé de revisar las tiendas"; la opción elegida y el orden de la lista **no cambian**. Si apareció algo mejor, se ofrece "Ver alternativas actualizadas".
3. **Esperado:** entre las 3 primeras no hay "Llave al Muro", "Limpia lavadoras" ni "Instalación". Buscar "repuesto lavadora": esos productos sí pueden aparecer.
4. Presionar "Buscar también en Lider…". **Esperado:** las tiendas ya consultadas dicen "leída hace un momento, sin costo"; solo se consulta Lider; se conserva la selección.
5. Presionar "Detener búsqueda" a mitad de una búsqueda. **Esperado:** se detiene y no siguen llegando productos.
6. Con la ayuda por voz activada: la búsqueda habla al empezar, al recomendar y al terminar, sin repetir mensajes ni anunciar cada tienda.

## Registro

| Fecha | Persona | Navegador y versión | Fuente (real / demostración) | Pruebas hechas | Problemas encontrados |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Los problemas se corrigen en una rama nueva desde `develop`. Al terminar, actualizar [ACCESSIBILITY.md](ACCESSIBILITY.md) y [FLOATING_GUIDE.md](FLOATING_GUIDE.md) con lo observado.
