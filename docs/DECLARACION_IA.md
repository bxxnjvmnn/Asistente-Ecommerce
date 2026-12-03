# Declaración de uso de inteligencia artificial

## 1. IA en el desarrollo

Este prototipo se desarrolló con apoyo de **Claude Code** (modelo Claude Opus 5.5, de Anthropic), un asistente de programación con inteligencia artificial.

El asistente participó en:

- La estructura del proyecto, el código del frontend, el backend y el paquete compartido.
- Las pruebas automatizadas (unitarias, de integración y end-to-end).
- La verificación de una muestra de productos contra sus fichas públicas (una solicitud por ficha, sin evadir bloqueos).
- La revisión pública de las páginas de resultados de Falabella, Ripley y Paris para las guías (con los resultados y límites descritos en [FLOATING_GUIDE.md](FLOATING_GUIDE.md)).
- La redacción de esta documentación.
- En la segunda etapa:
  - los flujos reales con Firecrawl (búsqueda + verificación automática) y el registro de sus tiempos;
  - la prueba de la ventana flotante en Chrome con ventana visible (automatizada con Playwright);
  - la revisión de la documentación pública del SDK de ElevenLabs y de fuentes sobre la Ley 21.719 (sin valor de revisión legal).

El equipo humano:

- Definió el problema, el público objetivo, los módulos, las restricciones de seguridad y privacidad y los criterios de aceptación.
- Revisa, prueba y decide qué se incorpora. **El equipo es responsable del contenido del proyecto.**

Integrantes del equipo: _(completar)_.

Criterios aplicados durante el desarrollo con IA:

- No se afirma que algo funciona si no se probó. Las pruebas pendientes se indican explícitamente (ventana flotante real, lectores de pantalla, auditoría WCAG, pruebas con personas usuarias). Firecrawl real se probó con 8 consultas y una verificación de 18 fichas de producto; los errores encontrados y los límites están en [FIRECRAWL.md](FIRECRAWL.md). Las pruebas unitarias no se usaron como prueba de que los precios reales sean correctos.
- No se inventaron datos de comercios: las etiquetas de botones se marcan como verificadas solo si se observaron en una página pública, con fecha y fuente.
- No se inventaron cifras de impacto (ver [MEDICION_IMPACTO.md](MEDICION_IMPACTO.md)).
- Los productos y tiendas del modo demostración son ficticios y están marcados como tales.
- No se incluyeron credenciales en el repositorio.

## 2. IA dentro del producto

A pesar del nombre, **PAUSA no usa modelos de lenguaje ni APIs de IA en su funcionamiento actual**:

| Función | Cómo funciona |
| --- | --- |
| Conversación | Motor de reglas en el navegador (`frontend/src/features/conversation/engine.ts`) |
| Interpretación de presupuestos y preferencias | Reglas en español chileno (`shared/src/query/`) |
| Recomendación | Puntaje determinista y explicable (`shared/src/ranking/recommend.ts`) |
| PAUSA Protect | Reglas sobre texto y dominios (`shared/src/protect/analyze.ts`) |
| Voz | Web Speech API del navegador. El reconocimiento puede procesarse en servidores del fabricante del navegador. |
| Búsqueda real | Firecrawl (servicio externo de búsqueda y extracción web). Su formato de extracción estructurada `product` puede apoyarse en modelos de IA del proveedor; PAUSA valida y limpia lo que recibe y nunca inventa datos faltantes. |

Se eligió así para que las respuestas sean predecibles y explicables, para no enviar conversaciones a terceros y para que ningún texto de una página o mensaje pueda cambiar el comportamiento del asistente.

El agente de voz de **ElevenLabs** se conectará en la última etapa (no está instalado). Para que no invente datos, solo podrá conocer productos mediante las 18 herramientas de [INTEGRACION.md](INTEGRACION.md), que devuelven datos de las tiendas y marcan lo desconocido. Los pasos están en [ELEVENLABS.md](ELEVENLABS.md). Cuando se integre, se documentará aquí: qué datos recibe, qué proveedor, y qué salvaguardas evitan que invente precios o características.
