# PAUSA Guía — Guía flotante de compra

## 1. Qué resuelve

Cuando la persona elige un producto, la compra ocurre en la página oficial del comercio, no en PAUSA. Ahí es donde más se pierde: botones con otro nombre, ventanas emergentes, inicio de sesión, cobros extra. PAUSA Guía la acompaña **encima de la tienda**, un paso a la vez, sin tocar la página del comercio.

**Límite importante:** PAUSA no ve ni controla la página de la tienda (no usa extensiones del navegador). La guía describe qué buscar y la persona confirma cada paso.

## 2. Cómo se activa

En la tarjeta del producto: **"Comprar con ayuda de PAUSA"** abre un diálogo con dos pasos:

1. **Activar mi asistente**: abre la guía flotante.
2. **Abrir {tienda}**: abre la página oficial del producto en una pestaña nueva (`target="_blank"`, `rel="noopener"`). PAUSA queda abierta.

El orden importa: el navegador solo permite abrir la ventana flotante como respuesta directa a un clic, así que se abre primero.

## 3. Modos de visualización

| Modo | Cuándo | Cómo |
| --- | --- | --- |
| **Ventana flotante (Document Picture-in-Picture)** | Chrome y Edge de escritorio (versión 116 o superior) | `documentPictureInPicture.requestWindow({width: 380, height: 560})`. Se copian los estilos, se aplican las mismas preferencias de accesibilidad y el panel de React se dibuja dentro con un *portal*. Queda encima de cualquier pestaña. Al cerrarla, el panel vuelve a PAUSA. |
| **Guía dentro de PAUSA** | Navegadores sin PiP (Firefox, Safari, celulares) | Botón "Activar guía en PAUSA": panel fijo dentro de la aplicación. La persona alterna entre la pestaña de la tienda y la de PAUSA. |
| **Ventana aparte** | Alternativa en escritorio sin PiP | "Abrir en ventana aparte" abre `/guia-ventana` como ventana pequeña. Se sincroniza con PAUSA mediante `BroadcastChannel`. |
| **Página completa** | Siempre disponible | `/guia`, útil en celular o con lector de pantalla. |

El estado de la guía se guarda en `sessionStorage` (se borra al cerrar el navegador).

Código: `frontend/src/features/floating-guide/` (`pip.ts`, `GuideHost.tsx`, `GuidePanel.tsx`, `BuyDialog.tsx`, `useGuideSync.ts`, `situations.ts`).

## 4. Las 8 etapas

| # | Etapa | Sensible |
| --- | --- | --- |
| 1 | Revisa el producto | |
| 2 | Agrega el producto al carrito | |
| 3 | Revisa tu carrito | |
| 4 | Inicia sesión o compra como invitado | **Sí**: micrófono apagado |
| 5 | Elige cómo recibirlo | |
| 6 | Revisa el costo final | |
| 7 | Paga de forma segura | **Sí**: micrófono apagado |
| 8 | Confirma tu compra | |

Cada paso muestra: instrucción, **nombres de botones a buscar**, lista de verificación con confirmaciones, consejo de seguridad, caminos alternativos, progreso ("Paso 3 de 8"), "Repetir" (lectura en voz alta), "Volver" y "Ya lo hice".

En los pasos sensibles el micrófono se bloquea automáticamente y la guía recuerda que nunca hay que compartir contraseñas, PIN ni códigos SMS, tampoco con PAUSA.

### Ayuda contextual

- **"No lo encuentro"**: ayuda escalonada: primero dónde suele estar y caminos alternativos; si sigue sin encontrarlo ("Sigo sin encontrarlo"), elegir lo que ve en pantalla o contactar el canal oficial de la tienda.
- **"Me aparece otra cosa"**: la persona elige su situación y recibe una instrucción concreta:
  - Me pide iniciar sesión
  - Me pide una dirección
  - Me aparece un precio diferente
  - No hay disponibilidad
  - Me pide elegir un vendedor
  - Me pide seleccionar un medio de pago
  - No reconozco esta pantalla
- **"Seguridad"**: el analizador de mensajes de PAUSA Protect ("¿Te pidieron algo extraño? Pega el mensaje y lo reviso."), dentro de la misma guía.
- **Preguntar**: por texto o voz (fuera de los pasos sensibles).

## 5. Guías por comercio y estado de verificación

Cada paso tiene un `verificationStatus`:

| Estado | Significado | Cómo se muestra |
| --- | --- | --- |
| `verified_public` | La etiqueta se observó en una página pública del comercio, con fecha y URL de origen | "✓ Verificado en página pública (fecha)" |
| `general` | Instrucción general, válida para la mayoría de las tiendas | "Instrucción general" |
| `pending_review` | Falta revisar este comercio | "Pendiente de revisión" |

Adaptadores (`backend/src/guides/registry.ts`): `FalabellaGuide`, `RipleyGuide`, `ParisGuide`, `VitrinaGuide` y `GenericRetailGuide`. Las guías específicas solo **sobrescriben** los pasos verificados; el resto se hereda de la guía general.

| Comercio | Revisión (2026-12-02) | Etiquetas verificadas |
| --- | --- | --- |
| **Falabella** | Página pública de resultados (`/falabella-cl/search?Ntt=lavadora`) | "Agregar al Carro", "Por …" (vendedor), "Envío a domicilio", "Retiro en un punto", "Patrocinado". **Ficha de producto, carrito y pago no verificados.** |
| **Ripley** | El sitio respondió HTTP 403 al acceso automático | Ninguna: usa la guía general |
| **Paris** | La página respondió, pero los productos se cargan con JavaScript y no aparecían en el contenido leído | Ninguna: usa la guía general |
| **VITRINA+** (práctica) | Tienda propia de PAUSA | Todas: "Agregar al carro", "Ver carro", "Continuar como invitado", "Despacho a domicilio", "Retiro en tienda", "Total", "Ir a pagar", "Pagar (simulado)" |
| Cualquier otro | — | Guía general |

Reglas que se siguieron para construir las guías:

- No se inició sesión en cuentas reales ni se completaron compras.
- No se intentó evadir bloqueos (el 403 de Ripley se respetó).
- No se inventaron nombres de botones: si no se verificó, la guía usa una instrucción general y lo dice.
- Cada guía tiene fecha de revisión, URL de origen y limitaciones visibles.

## 6. VITRINA+ — tienda de práctica

`/vitrina/p/:id` y `/vitrina/carro` simulan una tienda simple con carro, compra como invitado, despacho o retiro, resumen y pago simulado. Una franja amarilla indica siempre que es una tienda de práctica. No tiene campos de tarjeta ni pide datos personales.

En modo demostración, los productos ficticios enlazan a VITRINA+, de modo que la demostración recorre las 8 etapas sin depender de comercios reales.

## 7. Estado de las pruebas

- **Automatizadas (Playwright, Chrome):** el flujo completo de la demostración, desde la búsqueda hasta el pedido de práctica en VITRINA+, avanzando por la guía. Cuando la ventana flotante está disponible, la prueba la acepta; en el entorno automatizado se usa la guía dentro de PAUSA.
- **Unitarias:** panel de la guía, avance, ayuda y bloqueo del micrófono en pasos sensibles.
- **Prueba real en Chrome de escritorio con ventana visible** (`npm run check:pip`, con `npm run dev` en modo demostración; Chrome 158, macOS, 2026-12-02):

  | Comprobación | Resultado |
  | --- | --- |
  | Apertura de la ventana flotante | Se abre, título "PAUSA Guía", 380 × 560 px, con los estilos de PAUSA |
  | Persistencia al cambiar de pestaña | Sigue abierta con la tienda al frente |
  | Navegación al comercio | "Abrir tienda" abre la ficha en una pestaña nueva y la guía registra que la tienda se abrió |
  | Sincronización de estado | Avanzar en la ventana cambia el paso en PAUSA (0 → 1) |
  | Instrucciones por etapa | Muestra "Agrega el producto al carrito" con la instrucción de VITRINA+ |
  | Botones de confirmación | "Ya lo hice" queda bloqueado hasta marcar las casillas |
  | Lectura por voz | `speechSynthesis` activo o en cola, con subtítulo visible en la ventana |
  | Ayuda contextual | Se muestra dentro de la ventana |
  | Cierre y recuperación | Al cerrar la ventana, la guía vuelve a PAUSA en el mismo paso con un aviso; al reabrirla conserva el paso |
  | Navegador sin Document PiP | Ofrece "Activar guía en PAUSA" y "Abrir en ventana aparte" |

- **Límites de esa prueba:**
  - La manejó Playwright, no una persona.
  - La tienda fue VITRINA+ (mismo origen). En comercios reales la tienda está en otro dominio: PAUSA **no puede ver ni controlar** su página, y la guía para comercios no verificados es general.
  - Si se cierra la pestaña de PAUSA, la ventana flotante se cierra también (comportamiento de Chrome).
- **Pendiente:**
  - repetir la prueba con una persona;
  - ampliación de pantalla del sistema;
  - lectores de pantalla dentro de la ventana flotante;
  - Edge.
