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

> En la demostración se usa el **modo demostración** aunque haya API Key: es predecible y no depende de la red ni de los créditos. Si el equipo quiere mostrar una búsqueda real, hacerlo al final como extra (ver "Búsqueda real opcional").

## Guion

### 1. El problema (30 s)

> "Para comprar una lavadora hay que recorrer varias tiendas, cada una con botones distintos, letra chica y cobros que aparecen al final. Para muchas personas mayores eso significa pedir ayuda, pagar de más o caer en un fraude. PAUSA es un asistente independiente: todas las tiendas, una sola conversación."

### 2. Adaptarse a la persona (40 s)

1. En el inicio, bajo **"¿Cómo prefieres utilizar PAUSA?"**, elegir **"Ver con mayor facilidad"**: el texto crece, sube el contraste y los botones se agrandan al instante.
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

## Búsqueda real opcional

Solo si hay API Key y créditos, y después de probarla antes de la presentación:

1. En `backend/.env`: `FIRECRAWL_API_KEY=…` y `DEMO_MODE=false`. Reiniciar `npm run dev`. Con la clave configurada, el selector **"Tiendas reales / Demostración"** de Inicio y Exploración permite cambiar de fuente sin reiniciar; el modo demostración nunca usa Firecrawl.
2. Buscar algo concreto, por ejemplo **"hervidor eléctrico hasta 30 lucas"**. Una búsqueda nueva tarda entre 10 y 50 segundos.
3. Explicar que los resultados llegan de a poco, con el estado real de cada tienda ("Sodimac: 6 productos · Hites: revisando…"), que cada uno enlaza a la tienda real y que los datos que la tienda no informa se muestran como tales.
4. Mostrar la **verificación automática**. Mientras los resultados ya se pueden usar, PAUSA revisa en su ficha las 3 primeras recomendaciones ("Revisando 3 fichas…"). Cada tarjeta dice por escrito el resultado:
   - "Precio confirmado en la ficha";
   - "Precio actualizado desde la ficha";
   - "Pendiente de confirmación".

   Lo agotado, inexistente o distinto se excluye. En "Comprar con ayuda", "Qué revisé en la ficha" detalla los 8 datos.

   En las pruebas reales:
   - un microondas de Falabella decía $39.990 en la lista y $79.990 en la ficha;
   - tres fichas de Lider ya no existían.
5. El asistente espera esa revisión antes de dar su recomendación final ("Antes de recomendarte, estoy revisando en la ficha…").
6. **No usar vestuario** en la demostración: con Firecrawl real no da resultados útiles.
7. Cada búsqueda consume ≈7 créditos, más hasta 3 de la verificación automática (0 si la ficha ya se leyó). Repetir la misma consulta dentro de 10 minutos sale de la caché.

La integración real se probó el 2026-12-02 con 8 consultas (televisores, celulares, microondas, detergente, hervidor, lavadora) y una verificación de 18 fichas (ver [FIRECRAWL.md](FIRECRAWL.md#6-pruebas-reales-2026-12-02)). Aun así depende de la red, de los créditos y de las páginas de las tiendas ese día: probar la misma consulta 10–30 minutos antes de presentar y mantener el modo demostración como guion principal.
