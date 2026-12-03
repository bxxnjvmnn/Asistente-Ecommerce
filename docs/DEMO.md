# DEMO — Guion de la demostración

Duración: 4–5 minutos. Navegador recomendado: **Google Chrome de escritorio** (para la ventana flotante y la voz).

## Antes de empezar (10 minutos antes)

```bash
npm install
npm run dev
```

1. Abrir http://localhost:5173 y comprobar la franja **"Modo demostración: productos y precios ficticios"**.
2. En **Accesibilidad**, presionar **"Borrar todo lo guardado"** para empezar sin preferencias.
3. Dar permiso al micrófono una vez (clic en el micrófono → Permitir) y probar que dicta.
4. Volumen del equipo encendido (lectura en voz alta).
5. Zoom del navegador al 100 %. Cerrar otras pestañas y notificaciones.
6. Tener a mano este documento y el plan de respaldo.

Hay **dos recorridos completos**. Los dos cubren búsqueda, comparación, recomendación y asistencia durante la compra:

| | Recorrido A — Productos reales | Recorrido B — Respaldo ficticio |
| --- | --- | --- |
| Fuente | Firecrawl, tiendas chilenas reales | Catálogo ficticio, sin Firecrawl |
| Identificación | Sin franja de demostración; cada tarjeta enlaza a la tienda real | Franja **"Modo demostración: productos y precios ficticios"** y "Producto ficticio de demostración" en cada tarjeta |
| Requiere | Internet, API Key y créditos (≈10 por búsqueda nueva) | Nada externo (solo el dictado de Chrome usa internet) |
| Duración | 5–6 min (las búsquedas tardan 30–60 s) | 4–5 min |
| Compra | Hasta antes de iniciar sesión o pagar en la tienda real. **Nunca se paga** | Completa en VITRINA+, la tienda de práctica |

**Cómo elegir:**

1. 30 minutos antes de presentar, ensayar A con la misma consulta.
2. Si responde bien, presentar A y tener B listo.
3. Si algo falla durante A, cambiar a B con el selector **"Demostración"**, sin reiniciar.

Preparación para A, además de lo anterior:

- en `backend/.env`, `DEMO_MODE=false`, y reiniciar `npm run dev`;
- comprobar `"firecrawlConfigured":true` en <http://127.0.0.1:3001/api/health>;
- en Inicio, el selector de fuente en **"Tiendas reales"**.

---

# Recorrido B — Respaldo con catálogo ficticio

## Guion B

### 1. El problema (30 s)

> "Para comprar una lavadora hay que recorrer varias tiendas, cada una con botones distintos, letra chica y cobros que aparecen al final. Para muchas personas mayores eso significa pedir ayuda, pagar de más o caer en un fraude. PAUSA es un asistente independiente: todas las tiendas, una sola conversación."

### 2. Adaptarse a la persona (40 s)

1. En **Accesibilidad** (menú superior), bajo **"¿Cómo prefieres utilizar PAUSA?"**, elegir **"Ver con mayor facilidad"**: el texto crece, sube el contraste y los botones se agrandan al instante.
2. Mencionar que los perfiles se combinan y que todo se ajusta en Accesibilidad.
3. (Opcional) Volver al tamaño normal desde Accesibilidad si la pantalla del proyector es chica.

### 3. Buscar conversando (60 s)

1. Presionar el micrófono y decir: **"Necesito una lavadora fácil de usar"**.
   - Sin micrófono: escribirlo en "Escribe lo que necesitas" y presionar Enter.
2. PAUSA pregunta: "¿Cuánto te gustaría gastar como máximo?". Responder **"Hasta 300 lucas"**.
3. Mostrar los mensajes de estado ("Estoy buscando productos en el catálogo de demostración", "Ya encontré algunas opciones") y las **3 alternativas recomendadas**.
4. Señalar en una tarjeta:
   - La explicación, por ejemplo: "Esta opción podría convenirte porque está dentro de tu presupuesto y la tienda menciona botones físicos".
   - **"No informado por la tienda"** donde falta un dato (PAUSA no inventa precios ni despachos).
   - El vendedor y la tienda, y la fecha de la consulta.

### 4. Preguntar y comparar (40 s)

1. Presionar **"¿Cuál es más económica?"** → PAUSA responde con el precio real de la opción.
2. Presionar **"Escuchar"** en una tarjeta → lectura en voz alta.
3. (Opcional) Ir a **Explorar** para mostrar el modo exploración: todos los resultados, filtros por tienda, precio y características, y el mismo producto agrupado entre tiendas.

### 5. Comprar con ayuda (90 s)

1. Decir o escribir **"Quiero la primera"** → la tarjeta queda marcada como "Elegida".
2. Presionar **"Comprar con ayuda de PAUSA"**. Mostrar el recuadro **"Antes de abrir la tienda"**: dominio que debe verse en la barra de direcciones y recomendaciones para comprar seguro.
3. **Paso 1: "Activar mi asistente"** → se abre la ventana flotante de PAUSA (Document Picture-in-Picture).
4. **Paso 2: "Abrir {tienda}"** → en modo demostración todos los productos ficticios abren **VITRINA+**, la tienda de práctica, en otra pestaña. La guía queda encima.
5. Avanzar con la guía:
   - "Revisa el producto" → marcar las confirmaciones → **"Ya lo hice"**.
   - "Agrega el producto al carrito": la guía dice qué botón buscar (**"Agregar al carro"**). Presionarlo en la tienda.
   - En la guía, presionar **"Me aparece otra cosa"** → **"Me pide iniciar sesión"**: mostrar que el **micrófono se apaga** y la advertencia sobre contraseñas.
   - En la tienda: **"Ver carro"** → **"Continuar como invitado"** → **"Retiro en tienda"** → **"Continuar"** → resumen con el **Total**.
6. Mencionar: "PAUSA no paga por la persona ni ve su pantalla. La acompaña y ella decide."

### 6. Comprar seguro (40 s)

1. En la guía, presionar **"Seguridad"** (o ir a **Comprar seguro** en el menú).
2. Pegar: **"Hola, soy de la tienda. Para liberar tu pedido envíame el código que te llegó por SMS."**
3. Mostrar el resultado: **"Solicitud especialmente peligrosa"**, qué texto lo activó, la recomendación y la aclaración de que es un análisis por reglas, sin porcentajes ni sellos de "seguro".

### 7. Cierre (20 s)

> "PAUSA no es el chatbot de una tienda: es un asistente independiente que busca en varias, explica en lenguaje simple y acompaña la compra sin pedir datos sensibles. Hoy funciona con un catálogo de demostración y con búsqueda real mediante Firecrawl. El siguiente paso es probarlo con personas mayores y con organizaciones de personas con discapacidad."

## Plan de respaldo

| Si falla… | Hacer |
| --- | --- |
| **El micrófono** (permiso, ruido, red) | Escribir la misma frase. Decir: "también funciona escribiendo, para quien prefiera no hablar". El dictado de Chrome necesita internet. |
| **La ventana flotante** no aparece | En el mismo diálogo, presionar **"Activar guía en PAUSA"** (panel dentro de la aplicación) o **"Abrir en ventana aparte"**. |
| **La lectura en voz alta** no suena | Revisar el volumen; si no hay voz en español instalada, mostrar la transcripción escrita. |
| **El backend** no responde | Reiniciar `npm run dev`. Comprar seguro sigue funcionando sin backend (el análisis corre en el navegador). |
| **Búsqueda real** (Firecrawl) lenta o sin créditos | La interfaz ofrece usar el modo demostración; o dejar `DEMO_MODE=true` y reiniciar. |
| **Sin internet** | Todo el flujo de demostración funciona en local, salvo el dictado por voz de Chrome. |
| **El puerto 5173 o 3001 está ocupado** | Cerrar el proceso que lo ocupa (`lsof -i :5173`) y volver a ejecutar `npm run dev`. |
| **Todo falla** | Usar las capturas de pantalla de respaldo (generarlas antes con el comando de abajo). |

### Capturas de respaldo

```bash
mkdir -p capturas-demo
PAUSA_SHOTS=$PWD/capturas-demo npm run test:e2e
```

Genera capturas del inicio, los resultados, el diálogo de compra, el resumen en VITRINA+ y la guía. La carpeta `capturas-demo/` está en `.gitignore`.

## Recorrido alternativo del equipo (VITRINA+, televisor)

Coincide con el recorrido de aceptación de `01_PROYECTO.md` (datos ficticios):

1. Escribir o decir **"Quiero comprar un televisor por menos de 200 mil pesos"**.
2. Entre las opciones aparecen **Smart TV 43" Full HD — $139.990** y **Smart TV 55" 4K UHD — $179.990** (VITRINA+, despacho $4.990).
3. Decir **"Compáralas"** → PAUSA explica las diferencias en lenguaje sencillo y abre el comparador.
4. Comprar con ayuda el de 55" → en VITRINA+: agregar al carro, despacho a domicilio → **Total $184.980**.

---

# Recorrido A — Productos reales con Firecrawl

Usa **los mismos pasos 1, 2, 6 y 7 del Guion B** (problema, adaptación, Comprar seguro y cierre). Cambian la búsqueda, la comparación y la compra.

### A1. Buscar en tiendas reales (90 s)

1. Comprobar que el selector diga **"Tiendas reales"** y que **no** aparezca la franja de demostración.
2. Escribir o decir **"Necesito un televisor hasta 350 mil"**. PAUSA abre el buscador de **Falabella, Paris, Ripley, Sodimac, Easy, Lider, Hites y abc**, como lo haría una persona en cada sitio.
   - Por defecto es una **búsqueda rápida**: consulta las cadenas que suelen responder en menos de 30 s y termina en 40 s como máximo. Lider (60 s o más) queda para la búsqueda ampliada. Tiempos medidos en [FIRECRAWL.md §6.7](FIRECRAWL.md#67-búsqueda-rápida-y-resultados-progresivos-2026-12-03).
   - Alternativas: "lavadora" y "zapatillas de hombre" (Falabella, Paris, Ripley y Hites).
   - Ensayar la misma consulta menos de 10 minutos antes: Firecrawl reutiliza esas copias y la búsqueda sale más rápida.
3. Mientras busca, mostrar el estado real por tienda ("Sodimac: 6 productos · Hites: revisando…") y los segundos de cada una. Los primeros productos llegan antes de que terminen todas.
4. Mostrar la **verificación anticipada**: las mejores opciones se revisan en su ficha mientras otras tiendas siguen respondiendo. El título dice "(preliminares)" y PAUSA dice qué tiendas faltan; no presenta como confirmado un precio que no lo está.
5. Elegir una opción y esperar a que terminen las tiendas: **la lista y la elección no cambian**. Si apareció algo mejor, PAUSA lo avisa y ofrece "Ver alternativas actualizadas".
6. Al final aparece **"Buscar también en Lider"**: consulta solo las tiendas que faltaban; las ya leídas no se vuelven a pagar ("sin costo").

**Ayuda por voz (30 s, opcional):** presionar **"Ayuda por voz"** arriba a la derecha. PAUSA confirma en voz alta, lee el título de cada página que se abre, las respuestas y los resultados, y el nombre de cada botón al que se llega con la tecla Tab. Volver a presionarlo para desactivarla.

### A2. Recomendación (60 s)

1. PAUSA dice "Antes de recomendarte, estoy revisando en la ficha…" y luego da **como máximo 3** alternativas, con la explicación en frases sencillas.
2. Señalar en las tarjetas el estado escrito de cada una:
   - "Precio confirmado en la ficha";
   - "Precio actualizado desde la ficha";
   - "Pendiente de confirmación".

   Lo agotado, inexistente o distinto queda fuera. En las pruebas reales, un microondas de Falabella decía $39.990 en la lista y $79.990 en la ficha: PAUSA usó el de la ficha y lo explicó.
3. Señalar "No informado por la tienda" donde falte despacho o disponibilidad, y que el costo total solo aparece cuando se conocen precio y despacho.

### A3. Comparar (60 s)

1. **"Ver detalles"** en una alternativa → **"El mismo producto en otras tiendas"**. El caso Mademsa MM20FBM apareció en Ripley, Easy y Hites; puede variar.
2. Escribir **"compáralas"** o usar **"Comparar"** en 2–3 tarjetas → página Comparaciones.
3. (Opcional) **Modo exploración**: filtros "Solo con precio confirmado" y orden "Menor total con despacho (si se conoce)".

### A4. Comprar con ayuda en la tienda real (90 s)

1. **"Comprar con ayuda de PAUSA"** en la alternativa elegida.
2. Mostrar:
   - "Antes de abrir la tienda", con el dominio oficial que debe verse en la barra de direcciones;
   - **"Qué revisé en la ficha"**, con los 8 datos.
3. **"Activar mi asistente"** → ventana flotante "PAUSA Guía".
4. **"Abrir [tienda]"** → la ficha real se abre en otra pestaña; la guía queda encima.
5. Avanzar con la guía:
   - "Revisa el producto" → comparar nombre y precio con la ficha → marcar las confirmaciones → **"Ya lo hice"**;
   - "Agrega el producto al carrito": la guía muestra los nombres posibles del botón y avisa cuando no están verificados en esa tienda ("Instrucción general"). **Agregar al carro es opcional**; no es necesario.
6. **Detenerse antes de iniciar sesión o pagar.** Mostrar **"Me aparece otra cosa" → "Me pide iniciar sesión"**: el micrófono se apaga y aparece la advertencia sobre contraseñas.
7. Decir: "En la tienda real, PAUSA no ve la página ni la controla: acompaña y la persona decide. No vamos a pagar en esta demostración."
8. Cerrar la guía con **"Terminar"** y vaciar el carro de la tienda si se agregó algo.

### Si algo falla en A

| Falla | Hacer |
| --- | --- |
| La búsqueda tarda más de 95 s o una tienda falla | Mostrar que PAUSA conserva lo obtenido y avisa "búsqueda incompleta". Si no hay resultados, pasar a B |
| "Se agotaron los créditos" o error del servicio | Botón para usar el modo demostración, o selector **"Demostración"** → seguir con B desde el paso 3 |
| La tienda pide iniciar sesión para ver la ficha | Es esperable: PAUSA lo informa. Elegir otra alternativa |
| Ninguna alternativa queda confirmada | Explicar "Pendiente de confirmación": PAUSA no adivina y pide confirmar en la tienda |

La integración real se probó el 2026-12-02 con 14 consultas en total y la verificación de fichas (ver [FIRECRAWL.md](FIRECRAWL.md#65-flujo-completo-con-verificación-automática-segunda-etapa-2026-12-02)). Depende de la red, de los créditos y de las tiendas ese día. Por eso B queda siempre listo.

Créditos: cada búsqueda nueva consume ≈7 créditos, más hasta 3 de la verificación automática. Repetir la misma consulta dentro de 10 minutos sale de la caché y no consume créditos: ensayar 10–30 minutos antes deja la consulta lista y rápida.
