import type { ToolName, ToolResult } from '@pausa/shared';
import { create } from 'zustand';
import { isSynthesisSupported, recognitionSupport, speak, startListening, stopListening, stopSpeaking } from './speech';

/**
 * Arquitectura de voz desacoplada.
 *
 * 1. `SpeechProvider`: dictado (voz → texto) y lectura (texto → voz). Hoy: Web Speech API del navegador.
 *    El motor de conversación por reglas de PAUSA usa este proveedor.
 * 2. `ConversationalAgent`: un agente completo que escucha, conversa y habla (por ejemplo ElevenLabs Agents
 *    con la voz elegida por el equipo). Solo conoce productos a través de las 18 herramientas del contrato
 *    (`@pausa/shared` → assistant/tools.ts, implementadas en assistant-tools/pausaTools.ts).
 *
 * Conectar un agente nuevo NO requiere cambiar Firecrawl, el motor de recomendaciones, la comparación,
 * el modelo de productos, las preferencias de accesibilidad, el estado de la guía ni la seguridad:
 * basta con implementar `ConversationalAgent` y registrarlo con `useVoiceBackend.getState().setAgent()`.
 * Pasos exactos: docs/ELEVENLABS.md.
 */

export interface SpeechProvider {
  readonly id: string;
  readonly label: string;
  canListen(): boolean;
  canSpeak(): boolean;
  listen(onFinal: (text: string) => void): void;
  stopListening(): void;
  speak(text: string): void;
  stopSpeaking(): void;
}

export const webSpeechProvider: SpeechProvider = {
  id: 'web-speech',
  label: 'Voz del navegador (Web Speech API)',
  canListen: () => recognitionSupport().supported,
  canSpeak: () => isSynthesisSupported(),
  listen: startListening,
  stopListening,
  speak,
  stopSpeaking,
};

/** Herramientas tal como las espera un agente: reciben parámetros y devuelven JSON en texto. */
export type AgentClientTools = Record<ToolName, (params: unknown) => Promise<string>>;

export type AgentStatus = 'disconnected' | 'connecting' | 'listening' | 'speaking' | 'thinking';

export interface AgentCallbacks {
  /** Lo que dijo la persona (transcripción): se muestra siempre por escrito. */
  onUserTranscript(text: string): void;
  /** Lo que respondió el agente: se muestra siempre por escrito (subtítulos). */
  onAgentMessage(text: string): void;
  onStatus(status: AgentStatus): void;
  onError(message: string): void;
}

export interface ConversationalAgent {
  readonly id: string;
  readonly label: string;
  /** Debe llamarse desde un gesto de la persona y después del consentimiento de voz. */
  start(tools: AgentClientTools, callbacks: AgentCallbacks): Promise<void>;
  stop(): Promise<void>;
  /** Entrada escrita dentro de la misma conversación (alternativa completa a la voz). */
  sendText?(text: string): void;
}

/** Convierte las herramientas de PAUSA al formato de un agente (JSON en texto, nunca HTML ni instrucciones). */
export function toAgentClientTools(handlers: Record<ToolName, (input: unknown) => Promise<ToolResult>>): AgentClientTools {
  const out = {} as AgentClientTools;
  for (const name of Object.keys(handlers) as ToolName[]) {
    out[name] = async (params: unknown) => JSON.stringify(await handlers[name](params));
  }
  return out;
}

interface VoiceBackendState {
  speech: SpeechProvider;
  /** null = no hay agente conversacional: se usa el motor por reglas de PAUSA con Web Speech y texto. */
  agent: ConversationalAgent | null;
  setAgent: (agent: ConversationalAgent | null) => void;
}

export const useVoiceBackend = create<VoiceBackendState>()((set) => ({
  speech: webSpeechProvider,
  agent: null,
  setAgent: (agent) => set({ agent }),
}));
