import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recognitionSupport, startListening, stopListening, useVoice } from '../features/voice/speech';
import { VoiceStatus } from '../features/voice/VoiceControls';

/**
 * PRUEBAS CON RECONOCIMIENTO SIMULADO: verifican la lógica de PAUSA (manejo de eventos, mensajes,
 * reintento, instancias antiguas). NO prueban el servicio de voz del navegador ni un micrófono real:
 * eso está en `npm run check:voice` (navegador real + audio real) y en docs/VALIDACION_MANUAL.md §12.
 */
class FakeRec {
  static instances: FakeRec[] = [];
  lang = '';
  interimResults = false;
  continuous = false;
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onresult: ((e: unknown) => void) | null = null;
  started = false;
  aborted = false;
  constructor() {
    FakeRec.instances.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {}
  abort() {
    this.aborted = true;
  }
  addEventListener() {}
  // Simulación de lo que hace el navegador
  emitStart() {
    this.onstart?.();
  }
  emitError(error: string) {
    this.onerror?.({ error });
    this.onend?.();
  }
  emitFinal(text: string) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    this.onend?.();
  }
}

const w = window as unknown as { webkitSpeechRecognition?: unknown };
const nav = navigator as unknown as { brave?: unknown };

beforeEach(() => {
  FakeRec.instances = [];
  w.webkitSpeechRecognition = FakeRec;
  useVoice.setState({ listening: false, error: null, errorCode: null, canRetry: false, interim: '', micBlocked: false });
});
afterEach(() => {
  stopListening();
  delete w.webkitSpeechRecognition;
  delete nav.brave;
});

describe('Reconocimiento de voz (simulado): manejo de errores', () => {
  it('error "network": no afirma que falte internet y ofrece "Intentar de nuevo", que vuelve a escuchar', async () => {
    const onFinal = vi.fn();
    startListening(onFinal);
    const first = FakeRec.instances[0];
    expect(first.lang).toBe('es-CL');
    first.emitStart();
    first.emitError('network');

    const st = useVoice.getState();
    expect(st.errorCode).toBe('network');
    expect(st.error).not.toMatch(/internet/i);
    expect(st.error).toMatch(/servicio de reconocimiento/);
    expect(st.canRetry).toBe(true);
    expect(st.listening).toBe(false);

    render(<VoiceStatus />);
    expect(screen.getByRole('alert')).toHaveTextContent(/escribe tu solicitud/);
    await userEvent.setup().click(screen.getByRole('button', { name: /Intentar de nuevo/ }));
    expect(FakeRec.instances).toHaveLength(2);
    FakeRec.instances[1].emitStart();
    FakeRec.instances[1].emitFinal('necesito una lavadora');
    expect(onFinal).toHaveBeenCalledWith('necesito una lavadora');
  });

  it('permiso denegado: mensaje claro y sin reintento automático', () => {
    startListening(vi.fn());
    FakeRec.instances[0].emitError('not-allowed');
    expect(useVoice.getState().error).toMatch(/permiso/);
    expect(useVoice.getState().canRetry).toBe(false);
  });

  it('el "end" tardío de una escucha anterior no apaga la escucha nueva', () => {
    startListening(vi.fn());
    const old = FakeRec.instances[0];
    old.emitStart();
    startListening(vi.fn()); // segundo clic: aborta la anterior y crea otra
    const current = FakeRec.instances[1];
    expect(old.aborted).toBe(true);
    current.emitStart();
    old.onerror?.({ error: 'aborted' });
    old.onend?.(); // llega después, como en Chrome
    expect(useVoice.getState().listening).toBe(true);
    stopListening();
    expect(current.aborted).toBe(true);
  });

  it('Brave declara la API pero no la hace funcionar: se trata como no disponible', () => {
    nav.brave = { isBrave: () => Promise.resolve(true) };
    expect(recognitionSupport()).toEqual({ supported: false, reason: expect.stringMatching(/Brave no ofrece/) });
    startListening(vi.fn());
    expect(FakeRec.instances).toHaveLength(0);
    expect(useVoice.getState().error).toMatch(/Brave/);
    expect(useVoice.getState().canRetry).toBe(false);
  });

});
