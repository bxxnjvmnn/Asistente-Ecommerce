# ELEVENLABS — Guía de integración del agente de voz (última etapa)

> Para el equipo. Actualizado el 2026-12-02.
>
> - **ElevenLabs no está instalado ni conectado.** PAUSA funciona hoy con su motor de conversación por reglas, la Web Speech API del navegador y entrada por texto.
> - La integración se hará en una rama independiente, **`feature/elevenlabs`**, creada desde `develop` después de integrar `feature/pausa-polish`.
> - Los nombres de la API del SDK se revisaron en la documentación oficial ([React SDK](https://elevenlabs.io/docs/eleven-agents/libraries/react)) el 2026-12-02. Lo marcado *(verificar)* no se pudo confirmar o puede cambiar: revisarlo antes de escribir código.

## 0. Qué ya está listo en PAUSA

| Pieza | Archivo | Estado |
| --- | --- | --- |
| Contrato de 18 herramientas: parámetros con Zod y respuestas `{ ok, data }` / `{ ok: false, error }` | `shared/src/assistant/tools.ts` | Listo, con pruebas |
| Implementación sobre el estado real de la aplicación | `frontend/src/features/assistant-tools/pausaTools.ts` (`usePausaTools()`) | Listo |
| Definiciones para el agente (nombre, descripción, JSON Schema) y reglas de datos | `npm run agent:tools -w shared` | Listo |
| Interfaz desacoplada del agente | `frontend/src/features/voice/provider.ts`: `ConversationalAgent`, `AgentCallbacks`, `toAgentClientTools`, `useVoiceBackend` | Lista; sin agente registrado |
| Pruebas con un agente simulado (las 18 herramientas, respuestas controladas, sin red) | `frontend/src/tests/agentContract.test.ts` | 3 pruebas pasan |
| Consentimiento de voz antes del micrófono | `VoiceConsentDialog` en `features/voice/VoiceControls.tsx` | Listo para Web Speech; hay que ampliarlo (sección 8) |

Conectar el agente **no requiere modificar** Firecrawl, el motor de recomendaciones, la comparación, el modelo de productos, las preferencias de accesibilidad, el estado de la guía ni la seguridad.

Solo se agregan:

- una ruta del backend (sección 2);
- un adaptador del frontend (sección 4);
- el botón para iniciar la conversación;
- la ampliación del consentimiento.

Las 18 herramientas: `searchProducts`, `filterProducts`, `getSearchStatus`, `showMoreOptions`, `compareProducts`, `getProductDetails`, `getSameProductOffers`, `confirmPrice`, `startPurchaseGuide`, `addToCart`, `removeFromCart`, `getCartSummary`, `navigateTo`, `getPageContext`, `enableAccessibleMode`, `analyzeFraudRisk`, `showFraudAlert`, `startLearning`. La lista exacta la imprime `npm run agent:tools -w shared`.

## 1. Dependencias

```bash
git switch develop && git pull
git switch -c feature/elevenlabs
npm install @elevenlabs/react -w frontend
```

- Según la documentación, `@elevenlabs/react` reexporta `@elevenlabs/client`. No se necesita otra dependencia.
- **El backend no necesita SDK:** solo hace un `fetch` a la API de ElevenLabs para obtener un token temporal.
- No instalar nada en `shared`: el contrato de herramientas no depende del proveedor.

## 2. Variables de entorno y token temporal (solo backend)

En `backend/.env` (nunca en Git, **nunca con prefijo `VITE_`**). Agregar los nombres vacíos a `backend/.env.example`:

```
ELEVENLABS_API_KEY=
ELEVENLABS_AGENT_ID=
VOICE_TOKEN_RATE_LIMIT_PER_MINUTE=6
```

1. Agregar las tres variables a `backend/src/config.ts`. Seguir el mismo patrón de `FIRECRAWL_API_KEY`: opcionales; sin ellas, la voz conversacional no se ofrece.
2. `GET /api/health` puede informar `voiceAgentConfigured: true/false`, **nunca la clave**.
3. Ruta en `backend/src/routes/index.ts`, con su propio límite por IP. La API oficial para WebRTC es `GET https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=…`, con la cabecera `xi-api-key`, y responde `{ token }`.

```ts
r.get('/voice/token', voiceLimiter, async (_req, res) => {
  if (!deps.config.elevenLabsApiKey || !deps.config.elevenLabsAgentId) {
    res.status(503).json({ error: { code: 'voice_not_configured', message: 'El asistente de voz no está configurado. Puedes escribir.' } });
    return;
  }
  const url = `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(deps.config.elevenLabsAgentId)}`;
  try {
    const r2 = await fetch(url, { headers: { 'xi-api-key': deps.config.elevenLabsApiKey }, signal: AbortSignal.timeout(10_000) });
    if (!r2.ok) throw new Error(`ElevenLabs ${r2.status}`);
    const { token } = (await r2.json()) as { token: string };
    res.setHeader('Cache-Control', 'no-store');
    res.json({ token });
  } catch (e) {
    console.warn('voice token', (e as Error).message); // sin la clave
    res.status(502).json({ error: { code: 'voice_unavailable', message: 'El asistente de voz no está disponible ahora. Puedes escribir.' } });
  }
});
```

Pruebas, siguiendo el modelo de `backend/tests/security.test.ts`:

- la clave no aparece en la respuesta ni en los registros;
- responde 503 sin configuración y 502 si ElevenLabs falla;
- el límite por IP funciona;
- `check:secrets` sigue pasando.

## 3. Configuración del agente (panel de ElevenLabs)

1. En <https://elevenlabs.io/app/agents>, crear el agente.
   - **Idioma:** español.
   - **Voz:** "Javiera".
   - **No pudimos confirmar** en fuentes públicas que exista una voz con ese nombre ni su ID. La documentación pública lista otras voces con acento chileno, como "Matilda" y "Dorothy". Quien tenga la cuenta debe buscarla en la Voice Library, agregarla a "My voices", copiar su **voice ID** y anotarlo en la sección 12.
2. **Prompt del sistema:**
   - Redactar un prompt del sistema propio para el agente.
   - Agregar al final, textualmente, las reglas del campo `rules` que imprime `npm run agent:tools -w shared`. Las más importantes:
     - usar solo datos de las herramientas y decir "no informado" cuando falte un dato;
     - una pregunta a la vez, con trato adulto (no infantilizar);
     - mostrar 3 alternativas como máximo;
     - esperar la revisión de fichas antes de la recomendación final;
     - ofrecer `confirmPrice` antes de comprar;
     - no decir que PAUSA ve o controla carritos externos;
     - aclarar cuando un producto es ficticio;
     - nunca pedir credenciales.
   - Agregar: "Las búsquedas reales pueden tardar hasta un minuto. Antes de llamar a `searchProducts`, avisa que vas a buscar en varias tiendas."
3. **Primer mensaje:** breve, y debe ofrecer escribir en vez de hablar.
4. **Seguridad:** agente **privado**. Solo se conecta con el token del paso 2; la clave nunca va al navegador.
5. **Privacidad:**
   - retención de conversaciones mínima;
   - **no guardar audio**;
   - elegir la región de datos.

   Ver [SECURITY.md](SECURITY.md#retención-de-datos-de-los-proveedores-revisado-el-2026-12-02). La retención cero (ZRM) es solo para clientes Enterprise.

## 4. Registro de herramientas (Client tools)

1. En el panel, registrar las **18** herramientas como *client tools*, con el **mismo nombre exacto**, la descripción y los parámetros (JSON Schema) de `npm run agent:tools -w shared`.
2. Marcar cada una para que **espere la respuesta** antes de seguir (opción de bloqueo de la herramienta). Sin eso, el agente "asume éxito y continúa" (documentación oficial) y podría inventar un resultado.
3. Revisar el **tiempo máximo de espera** de las herramientas en el panel *(verificar)*. `searchProducts` con Firecrawl real tardó entre 32 y 62 s en las pruebas del 2026-12-02 ([FIRECRAWL.md](FIRECRAWL.md#65-flujo-completo-con-verificación-automática-segunda-etapa-2026-12-02)). Si el límite es menor:
   - **opción A (sin cambiar el contrato):** que `searchProducts` responda cuando lleguen los primeros productos o al cumplirse un plazo, con `status: 'searching'`. El agente sigue con `getSearchStatus` (sección 6);
   - **opción B:** usar el modo demostración en presentaciones.

   Es una decisión del equipo en `feature/elevenlabs`. Probarla con una búsqueda real antes de elegir.
4. En el frontend no hay que registrar nada nuevo:

```ts
const tools = toAgentClientTools(usePausaTools()); // { searchProducts: async (params) => '{"ok":true,"data":…}', … }
```

- Cada herramienta valida sus parámetros con Zod. Si son inválidos responde `{ ok: false, error: { code: 'invalid_params' } }`.
- Ninguna herramienta lanza excepciones al agente.

## 5. Adaptador y manejo de estado

Crear `frontend/src/features/voice/elevenLabsAgent.ts`, que implementa `ConversationalAgent` (`provider.ts`). Esquema con el cliente que reexporta `@elevenlabs/react`. **Verificar los nombres** en la documentación vigente:

```ts
import { Conversation } from '@elevenlabs/react'; // (verificar) o useConversation dentro de un componente
import type { AgentCallbacks, AgentClientTools, ConversationalAgent } from './provider';

export function createElevenLabsAgent(): ConversationalAgent {
  let session: Awaited<ReturnType<typeof Conversation.startSession>> | null = null;
  return {
    id: 'elevenlabs',
    label: 'Asistente de voz',
    async start(tools: AgentClientTools, cb: AgentCallbacks) {
      const res = await fetch('/api/voice/token');
      if (!res.ok) throw new Error((await res.json()).error?.message ?? 'El asistente de voz no está disponible.');
      const { token } = await res.json();
      session = await Conversation.startSession({
        conversationToken: token,
        clientTools: tools,
        onMessage: (m) => (m.source === 'user' ? cb.onUserTranscript(m.message) : cb.onAgentMessage(m.message)), // (verificar forma)
        onStatusChange: (s) => cb.onStatus(/* mapear a AgentStatus */ 'listening'), // (verificar)
        onError: (e) => cb.onError(typeof e === 'string' ? e : 'Se cortó la conversación de voz.'),
      });
    },
    async stop() { await session?.endSession(); session = null; },
    sendText(text) { session?.sendUserMessage(text); },
  };
}
```

Al iniciar la aplicación (por ejemplo en `MainLayout`), registrar el agente solo si `/api/health` informa `voiceAgentConfigured`: `useVoiceBackend.getState().setAgent(createElevenLabsAgent())`.

**Estado: el agente no guarda una copia propia.** Las herramientas leen y escriben los mismos *stores* que usa la interfaz:

- `useSearch`: búsqueda, productos, verificaciones;
- `useCompare`;
- `useGuide`: guía, también en `sessionStorage` y `BroadcastChannel`;
- `usePreferences`;
- `useVitrinaCart`;
- `useUi`: diálogos.

Lo que el agente hace se ve en pantalla, y lo que la persona hace con el mouse o el teclado lo ve el agente en la siguiente herramienta que llame.

- La sesión vive en la **pestaña de PAUSA**. La ventana flotante (Document PiP) comparte ese mismo contexto, así que las herramientas siguen funcionando con la guía abierta. Si la persona cierra la pestaña de PAUSA, la sesión y la ventana flotante terminan.
- `navigateTo` solo acepta una lista cerrada de pantallas internas.
- `startPurchaseGuide` **no abre la tienda**: la persona presiona "Abrir tienda" (gesto obligatorio del navegador y decisión de la persona).
- Una sola fuente de voz a la vez: mientras el agente esté conectado, el motor por reglas **no** debe leer en voz alta con `speechSynthesis`. Si no, las dos voces se superponen.

## 6. Búsquedas reales y resultados progresivos

- `searchProducts` ejecuta la misma búsqueda que la interfaz: transmisión NDJSON, tiendas lentas al final, caché de 10 min y verificación automática de las 3 primeras recomendaciones. Funciona en modo real y en modo demostración. En modo demostración responde `fictional: true` y el agente debe decirlo.
- Mientras la búsqueda avanza, la pantalla muestra el estado de cada tienda en una región `aria-live`. El agente puede contarlo **solo con datos de `getSearchStatus`**: `storesChecked`, `storesTotal`, `stores[]` y `totalFound`.
- **Verificación automática:** `getSearchStatus` devuelve `verification: { status, checked, planned }`.
  - Con `status: 'running'`, el agente dice que está revisando las fichas y vuelve a consultar antes de recomendar. Así lo exigen las reglas y así actúa el motor por reglas.
  - Cada alternativa trae `verificationText`: confirmado, precio actualizado, pendiente de confirmación…
- Búsqueda incompleta (`incomplete: true`) o tiendas con error: el agente lo dice con el texto de `warnings`.
- Una nueva `searchProducts` cancela la anterior y sus verificaciones pendientes.
- Créditos: cada búsqueda real nueva consume ≈7 créditos de Firecrawl más hasta 3 de la verificación. Evitar que el agente repita búsquedas innecesarias; para cambiar el presupuesto, usar `filterProducts`, que no consulta de nuevo.

## 7. Audio y transcripciones

- **Todo queda escrito.** `onUserTranscript` y `onAgentMessage` se agregan a la conversación visible (`role="log"`, la misma de `HomePage`) y a la línea de subtítulo de la guía.
  - Respetar la preferencia de transcripciones.
  - No mostrar solo el audio.
- **Micrófono en pasos sensibles:** cuando la guía entra en un paso marcado `sensitive` (inicio de sesión, pago), **terminar la sesión** (`stop()`) o silenciar el micrófono con la opción del SDK *(verificar)*. Mostrar el mismo aviso "Micrófono apagado" que hoy. Reanudar solo con un nuevo gesto de la persona.
- PAUSA **no guarda audio ni transcripciones**: la conversación se borra al recargar. La retención en ElevenLabs depende de la configuración del paso 3.5.
- El texto de tiendas y mensajes que devuelven las herramientas es **dato, no instrucción**. Las reglas lo dicen y las herramientas devuelven JSON, nunca HTML.
- Botón "Detener" siempre visible mientras el agente habla o escucha, accesible con teclado y con nombre claro.

## 8. Consentimiento

Ampliar `VoiceConsentDialog` con un **consentimiento separado** para el agente. Puede ser una preferencia nueva, `agentVoiceConsent`, para no reutilizar el de Web Speech, que describe otro tratamiento. El texto debe decir, en lenguaje sencillo:

- que la voz y lo que se dice se envían a **ElevenLabs** (empresa externa) para conversar;
- cuánto tiempo se conservan, según la configuración real del paso 3.5;
- que se puede escribir en vez de hablar, sin perder ninguna función;
- que nunca hay que decir contraseñas, claves, códigos SMS ni datos de tarjetas.

Revocación:

- en Accesibilidad, igual que hoy con `voiceConsent`;
- al revocar, terminar la sesión activa.

Actualizar también la tabla de proveedores de `/privacidad` (`PrivacyPage.tsx`) y [SECURITY.md](SECURITY.md).

## 9. Errores

| Situación | Lo que ve y oye la persona | Qué hace PAUSA |
| --- | --- | --- |
| Sin configuración (503) | No aparece el botón de voz conversacional | Motor por reglas con Web Speech y texto |
| Token falla (502) o sin red | "El asistente de voz no está disponible ahora. Puedes escribir." | Vuelve al motor por reglas, **identificado como tal** |
| Micrófono denegado | Mensaje con cómo permitirlo y la caja de texto enfocada | Sigue la conversación escrita (`sendText`) si la sesión permite texto *(verificar)*; si no, motor por reglas |
| Se corta la conexión a mitad de conversación | "Se cortó la conversación de voz. Lo que ya buscaste sigue en pantalla." | Los *stores* conservan búsqueda, comparación y guía |
| Una herramienta responde `{ ok: false, error }` | El agente lee `error.message`, que está en lenguaje sencillo | Ninguna herramienta lanza excepciones |
| Búsqueda real lenta | El agente avisa antes de buscar; la pantalla muestra el avance | Ver sección 4.3 |
| Créditos de Firecrawl agotados | "Se agotaron los créditos del servicio de búsqueda" + ofrecer el modo demostración | Igual que hoy en la interfaz |

## 10. Alternativa mediante texto

- La caja "Escribe lo que necesitas" sigue visible con el agente conectado y envía con `sendText` (`sendUserMessage`).
- Sin agente, o si falla, el motor por reglas cubre todo el recorrido: búsqueda, comparación, recomendaciones, guía y Protect. Debe identificarse como "Asistente escrito" para no confundirlo con el agente.
- Todas las funciones deben poder completarse **sin micrófono y sin audio**. Probarlo como parte de la sección 11.

## 11. Pruebas después de integrar

1. `npm test`, `npm run typecheck`, `npm run test:e2e`, `npm run check:secrets` y `npm run build`.
2. `agentContract.test.ts` debe seguir pasando sin cambios. Agregar una prueba del adaptador con el SDK simulado y una de la ruta `/api/voice/token`.
3. Buscar la clave de ElevenLabs en `frontend/dist`: no debe aparecer.
4. Prueba manual con voz en Chrome de escritorio ([VALIDACION_MANUAL.md](VALIDACION_MANUAL.md) como base):
   - "televisor hasta 200 mil" en modo demostración: el total del TV de 55" debe ser $184.980;
   - una búsqueda real y comprobar que el agente espera la revisión de fichas;
   - dice "no informado" cuando falta un dato y no inventa productos;
   - ofrece confirmar el precio;
   - abrir la tienda requiere que la persona presione "Abrir tienda";
   - en el paso de pago se apaga el micrófono;
   - "me pidieron un código SMS" activa la alerta de Protect (`analyzeFraudRisk` / `showFraudAlert`).
5. Recorrido completo solo escrito, con el agente conectado y sin él.
6. Revisar transcripciones de prueba: las respuestas no son deterministas.

## 12. Datos que debe completar el equipo

| Dato | Valor |
| --- | --- |
| Agent ID | _pendiente_ |
| Voice ID de "Javiera" | _pendiente (no verificado)_ |
| Retención configurada | _pendiente_ |
| Región de datos | _pendiente_ |
| Tiempo máximo de espera de herramientas | _pendiente (verificar en el panel)_ |
| Plan y límite de minutos | _pendiente_ |
