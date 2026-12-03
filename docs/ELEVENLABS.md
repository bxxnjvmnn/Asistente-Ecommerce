# ELEVENLABS — Instrucciones para conectar el agente de voz (última etapa)

> Para el equipo. Escrito el 2026-12-02. **ElevenLabs todavía no está instalado ni conectado.** PAUSA funciona hoy con su motor de conversación por reglas, la Web Speech API del navegador y entrada por texto.
> La API del SDK se revisó en la documentación oficial ([React SDK](https://elevenlabs.io/docs/eleven-agents/libraries/react)) el 2026-12-02. Vuelve a revisarla antes de integrar: puede cambiar.

## 0. Qué ya está listo en PAUSA

| Pieza | Archivo | Estado |
| --- | --- | --- |
| Contrato de 18 herramientas (parámetros con Zod, respuestas `{ ok, data }` / `{ ok: false, error }`) | `shared/src/assistant/tools.ts` | Listo, con pruebas |
| Implementación sobre el estado real de la aplicación | `frontend/src/features/assistant-tools/pausaTools.ts` (`usePausaTools()`) | Listo |
| Definiciones para el agente (nombre, descripción, JSON Schema) | `npm run agent:tools -w shared` | Listo |
| Reglas de datos para el prompt | `ASSISTANT_DATA_RULES` (mismo archivo) | Listo |
| Interfaz desacoplada del agente | `frontend/src/features/voice/provider.ts` (`ConversationalAgent`, `toAgentClientTools`, `useVoiceBackend`) | Lista; sin agente registrado |
| Pruebas con un agente simulado (las 18 herramientas, respuestas controladas, sin red) | `frontend/src/tests/agentContract.test.ts` | 3 pruebas pasan |
| Consentimiento de voz antes del micrófono | `VoiceConsentDialog` en `features/voice/VoiceControls.tsx` | Listo (texto de Web Speech; ampliar para ElevenLabs) |

Conectar el agente **no requiere modificar**: Firecrawl, el motor de recomendaciones, la comparación, el modelo de productos, las preferencias de accesibilidad, el estado de la guía ni la seguridad. Solo se agregan los archivos de los pasos 3 y 4.

## 1. Configurar el agente en ElevenLabs (panel web)

1. En <https://elevenlabs.io/app/agents>, crear el agente **PAUSA**.
2. **Idioma:** español. **Voz:** "Javiera".
   - Abrir la Voice Library, buscar "Javiera", agregarla a "My voices" y copiar su **voice ID**.
   - **No pudimos confirmar** en fuentes públicas que exista una voz con ese nombre ni su ID. La documentación pública de ElevenLabs lista otras voces con acento chileno, por ejemplo "Matilda" y "Dorothy". Quien tenga la cuenta debe verificar el ID y anotarlo en la tabla del paso 7.
3. **Prompt del sistema:** usar el de `03_ELEVENLABS.md` (rama `main`) y agregar al final, textualmente, las reglas que imprime `npm run agent:tools -w shared` (campo `rules`). Las más importantes:
   - usar solo datos de las herramientas y decir "no informado" cuando falte un dato;
   - hacer una pregunta a la vez y mostrar como máximo 3 alternativas;
   - ofrecer `confirmPrice` antes de comprar;
   - no decir que PAUSA ve o controla carritos externos;
   - aclarar cuando un producto es ficticio;
   - nunca pedir credenciales.
4. **Herramientas de cliente (Client tools):** registrar las 18 con el **mismo nombre exacto**, la descripción y los parámetros que imprime `npm run agent:tools -w shared`.
   - Marcar cada una para que **bloquee la conversación hasta recibir la respuesta**. Sin eso, el agente "asume éxito y continúa" (documentación oficial) y podría inventar un resultado.
5. **Privacidad (configuración del agente):**
   - desactivar o minimizar la retención de conversaciones;
   - no guardar audio;
   - elegir la región de datos.
   - Revisar [SECURITY.md](SECURITY.md#retención-de-datos-de-los-proveedores-revisado-el-2026-12-02). La retención cero (ZRM) es solo para clientes Enterprise.
6. **Seguridad:** dejar el agente **privado** (requiere un token emitido por el backend). La clave nunca va al navegador.

## 2. Variables de entorno (solo backend)

En `backend/.env` (nunca en Git, nunca con prefijo `VITE_`); agregar los nombres vacíos a `backend/.env.example`:

```
ELEVENLABS_API_KEY=
ELEVENLABS_AGENT_ID=
```

## 3. Endpoint de token temporal (backend)

Agregar a `backend/src/config.ts` las dos variables. Después, agregar en `backend/src/routes/index.ts` una ruta con su propio límite por IP. La API oficial para WebRTC es `GET https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=…` con la cabecera `xi-api-key`, y responde `{ token }`.

```ts
r.get('/voice/token', voiceLimiter, async (_req, res) => {
  if (!deps.config.elevenLabsApiKey || !deps.config.elevenLabsAgentId) {
    res.status(503).json({ error: { code: 'voice_not_configured', message: 'El asistente de voz no está configurado.' } });
    return;
  }
  const url = `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(deps.config.elevenLabsAgentId)}`;
  const r2 = await fetch(url, { headers: { 'xi-api-key': deps.config.elevenLabsApiKey }, signal: AbortSignal.timeout(10_000) });
  if (!r2.ok) {
    res.status(502).json({ error: { code: 'voice_unavailable', message: 'El asistente de voz no está disponible ahora. Puedes escribir.' } });
    return;
  }
  const { token } = (await r2.json()) as { token: string };
  res.setHeader('Cache-Control', 'no-store');
  res.json({ token });
});
```

Pruebas: la clave no aparece en la respuesta, el límite por IP funciona y la ruta responde 503 sin configuración. Seguir el modelo de `backend/tests/security.test.ts`.

## 4. Adaptador del agente (frontend)

1. `npm install @elevenlabs/react -w frontend`. Según la documentación, este paquete reexporta `@elevenlabs/client`.
2. Crear `frontend/src/features/voice/elevenLabsAgent.tsx`, que implementa `ConversationalAgent` (`provider.ts`).

Esquema con el hook `useConversation` (verificar los nombres en la documentación vigente):

```tsx
import { useConversation } from '@elevenlabs/react';
import { usePausaTools } from '../assistant-tools/pausaTools';
import { toAgentClientTools, useVoiceBackend } from './provider';

export function useElevenLabsAgent() {
  const tools = toAgentClientTools(usePausaTools());
  const conversation = useConversation({
    clientTools: tools,
    onMessage: (m) => {/* mostrar SIEMPRE por escrito: transcripción del usuario y respuesta del agente */},
    onError: (e) => {/* mensaje comprensible + volver al modo escrito */},
  });
  return {
    async start() {
      const { token } = await fetch('/api/voice/token').then((r) => r.json());
      await conversation.startSession({ conversationToken: token });
    },
    stop: () => conversation.endSession(),
    sendText: (t: string) => conversation.sendUserMessage(t),
    status: conversation.status,
    isSpeaking: conversation.isSpeaking,
  };
}
```

3. En `HomePage`, cuando `useVoiceBackend().agent` exista, mostrar el botón "Conversar con PAUSA (voz)".
   - Debe abrirse después del consentimiento.
   - Debe mantener visibles la caja de texto (`sendUserMessage`), la transcripción (`role="log"`) y "Detener".
   - Si el agente falla, se vuelve al motor por reglas con un mensaje claro.
   - El motor por reglas sigue siendo el respaldo, **identificado como tal**.
4. Ampliar el texto de `VoiceConsentDialog`: con ElevenLabs, el audio se envía a ElevenLabs (no al navegador). Indicar qué retiene y por cuánto tiempo, según la configuración del paso 1.5.

Nada más cambia: las herramientas leen y escriben el mismo estado (`useSearch`, `useCompare`, `useGuide`, `usePreferences`, `useVitrinaCart`).

## 5. Pruebas después de integrar

1. `npm test`, `npm run typecheck`, `npm run test:e2e`, `npm run check:secrets` y `npm run build`.
2. Buscar la clave de ElevenLabs en `frontend/dist`: no debe aparecer.
3. Prueba manual con voz en Chrome de escritorio:
   - búsqueda "televisor hasta 200 mil" en modo demostración: el total del TV de 55" debe ser $184.980;
   - el agente dice "no informado" cuando falta un dato;
   - no inventa productos;
   - ofrece confirmar el precio;
   - abrir la guía requiere que la persona presione "Abrir tienda";
   - un mensaje con "código SMS" activa la alerta.
4. Probar la alternativa escrita completa con el agente conectado (`sendUserMessage`).

## 6. Riesgos conocidos

- Si una herramienta no queda marcada como bloqueante, el agente puede seguir sin esperar el dato.
- Que las respuestas del agente no sean deterministas no exime de usar solo datos de las herramientas. Hay que revisar transcripciones de prueba.
- El costo y los límites de minutos de ElevenLabs dependen del plan del equipo. No están revisados aquí.

## 7. Datos que debe completar el equipo

| Dato | Valor |
| --- | --- |
| Agent ID | _pendiente_ |
| Voice ID de "Javiera" | _pendiente (no verificado)_ |
| Retención configurada | _pendiente_ |
| Región de datos | _pendiente_ |
