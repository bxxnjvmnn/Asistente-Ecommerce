import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../App';
import { announce, speak, startListening, stopSpeaking, useVoice } from '../features/voice/speech';
import { describeControl, pageIntro, VOICE_HELP_ON } from '../features/voice/voiceHelp';
import { useAnnouncer } from '../store/announcer';
import { DEFAULT_PREFERENCES, usePreferences } from '../store/preferences';

/**
 * AYUDA POR VOZ con síntesis SIMULADA: se comprueba QUÉ texto pide leer PAUSA y cuándo.
 * No prueba la voz real del navegador ni un lector de pantalla (ver docs/VALIDACION_MANUAL.md §13).
 */
let spoken: string[] = [];

let synthState = { speaking: false, pending: false };
let utterances: { text: string; onend: (() => void) | null }[] = [];

function stubSynthesis() {
  spoken = [];
  utterances = [];
  synthState = { speaking: false, pending: false };
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string;
    lang = '';
    rate = 1;
    voice: unknown = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  });
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speak: (u: { text: string; onend: (() => void) | null }) => {
        spoken.push(u.text);
        utterances.push(u);
      },
      cancel: () => {},
      getVoices: () => [],
      get speaking() {
        return synthState.speaking;
      },
      get pending() {
        return synthState.pending;
      },
    },
  });
}

function renderApp(path = '/') {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'ok', firecrawlConfigured: false, demoMode: true, limits: { searchLimit: 10, scrapeLimit: 5, scrapeConcurrency: 2, cacheTtlSeconds: 600 }, time: '' })));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  usePreferences.setState({ ...DEFAULT_PREFERENCES });
  useVoice.setState({ listening: false, lastSpoken: '', caption: '' });
  useAnnouncer.setState({ alert: null, polite: '' });
  stubSynthesis();
  stopSpeaking();
  spoken = [];
});
afterEach(() => {
  delete (window as { speechSynthesis?: unknown }).speechSynthesis;
});

describe('Botón "Ayuda por voz" (síntesis simulada)', () => {
  it('está en el encabezado de todas las páginas, se activa y desactiva, y lo confirma hablando', async () => {
    renderApp('/');
    const user = userEvent.setup();
    const btn = screen.getByRole('button', { name: 'Ayuda por voz' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');

    await user.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(usePreferences.getState()).toMatchObject({ readAloud: true, repeatInstructions: true });
    expect(spoken.at(-1)).toBe(VOICE_HELP_ON);

    await user.click(btn);
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(usePreferences.getState()).toMatchObject({ readAloud: false, repeatInstructions: false });
    expect(spoken.at(-1)).toBe('Ayuda por voz desactivada.');
  });

  it('activada: al abrir otra página lee su título y su descripción', async () => {
    usePreferences.setState({ readAloud: true });
    const router = renderApp('/');
    await router.navigate('/comprar-seguro');
    await waitFor(() => expect(spoken.at(-1)).toMatch(/^Comprar seguro\. .*revisa señales de riesgo/));
  });

  it('desactivada: cambiar de página no habla', async () => {
    const router = renderApp('/');
    await router.navigate('/comprar-seguro');
    await new Promise((r) => setTimeout(r, 250));
    expect(spoken).toEqual([]);
  });

  it('activada: lee las alertas visibles', async () => {
    usePreferences.setState({ readAloud: true });
    renderApp('/');
    useAnnouncer.getState().raise('Atención: este enlace no es de la tienda oficial.', 'danger');
    expect(spoken.at(-1)).toBe('Atención: este enlace no es de la tienda oficial.');
  });

  it('si el navegador no puede hablar, lo explica y no se activa', async () => {
    delete (window as { speechSynthesis?: unknown }).speechSynthesis;
    renderApp('/');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ayuda por voz' }));
    expect(usePreferences.getState().readAloud).toBe(false);
    expect(screen.getByRole('alert')).toHaveTextContent(/no puede leer en voz alta/);
  });
});

describe('Lectura de controles al llegar con el teclado', () => {
  it('describe botones, enlaces, campos y casillas con su estado', () => {
    document.body.innerHTML = `
      <button id="b" aria-pressed="true">Ayuda por voz</button>
      <a id="a" href="/comparar">Comparaciones</a>
      <label for="q">Escribe lo que necesitas</label><input id="q" value="televisor" />
      <label><input id="c" type="checkbox" /> Letra más grande</label>
      <button id="m" aria-expanded="false" aria-label="Menú"></button>
      <div id="d">Texto suelto</div>`;
    const $ = (id: string) => document.getElementById(id)!;
    expect(describeControl($('b'))).toBe('Ayuda por voz, botón, activado');
    expect(describeControl($('a'))).toBe('Comparaciones, enlace');
    expect(describeControl($('q'))).toBe('Escribe lo que necesitas, campo de texto. Escrito: televisor');
    expect(describeControl($('c'))).toBe('Letra más grande, casilla, desactivado');
    expect(describeControl($('m'))).toBe('Menú, botón, cerrado');
    expect(describeControl($('d'))).toBeNull();
  });

  it('leer el nombre de un botón no cambia lo que repite "Repetir"', () => {
    speak('La opción 1 es un televisor.');
    speak('Repetir, botón', { remember: false });
    expect(useVoice.getState().lastSpoken).toBe('La opción 1 es un televisor.');
  });

  it('la presentación de la página usa solo lo que está escrito en ella', () => {
    document.body.innerHTML = `<main id="contenido"><header><h1>Mis comparaciones</h1><p>Compara hasta 3 productos.</p></header></main>`;
    expect(pageIntro()).toBe('Mis comparaciones. Compara hasta 3 productos.');
  });
});

describe('Sin repeticiones ni interrupciones excesivas (síntesis simulada)', () => {
  /** Termina la lectura actual, como lo haría el navegador. */
  const finishCurrent = () => {
    synthState.speaking = false;
    utterances.at(-1)?.onend?.();
  };

  it('un aviso automático espera a que termine la lectura en curso, y no se repite', () => {
    usePreferences.setState({ readAloud: true });
    announce('Encontré 12 opciones. La opción 1 es un Smart TV.');
    synthState.speaking = true;
    announce('Ya encontré algunas opciones. Sigo revisando otras tiendas.');
    announce('Ya encontré algunas opciones. Sigo revisando otras tiendas.');
    expect(spoken).toEqual(['Encontré 12 opciones. La opción 1 es un Smart TV.']);
    finishCurrent();
    expect(spoken).toEqual(['Encontré 12 opciones. La opción 1 es un Smart TV.', 'Ya encontré algunas opciones. Sigo revisando otras tiendas.']);
    finishCurrent();
    // El mismo aviso, recién leído, no se vuelve a leer.
    announce('Ya encontré algunas opciones. Sigo revisando otras tiendas.');
    expect(spoken).toHaveLength(2);
  });

  it('lo que la persona pide (Tab, "Escuchar") se lee de inmediato y descarta los avisos en cola', () => {
    usePreferences.setState({ readAloud: true });
    announce('Encontré 12 opciones.');
    synthState.speaking = true;
    announce('Revisé las fichas.');
    speak('Comparaciones, enlace', { remember: false });
    expect(spoken.at(-1)).toBe('Comparaciones, enlace');
    finishCurrent();
    expect(spoken).not.toContain('Revisé las fichas.');
  });

  it('un aviso automático no corta un dictado en curso (queda escrito)', () => {
    usePreferences.setState({ readAloud: true });
    useVoice.setState({ listening: true });
    announce('Ya encontré algunas opciones.');
    expect(spoken).toEqual([]);
    expect(useVoice.getState().lastSpoken).toBe('Ya encontré algunas opciones.');
  });
});

describe('Si falla el reconocimiento de voz ("Buscar hablando")', () => {
  it('la ayuda por voz sigue leyendo y la búsqueda escrita sigue disponible', async () => {
    const w = window as unknown as { webkitSpeechRecognition?: unknown };
    class FailingRec {
      lang = '';
      interimResults = false;
      continuous = false;
      maxAlternatives = 1;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      start() {
        this.onstart?.();
        this.onerror?.({ error: 'network' });
        this.onend?.();
      }
      stop() {}
      abort() {}
      addEventListener() {}
    }
    w.webkitSpeechRecognition = FailingRec;
    renderApp('/');
    startListening(() => {});
    expect(useVoice.getState().errorCode).toBe('network');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Ayuda por voz' }));
    expect(spoken.at(-1)).toMatch(/^Ayuda por voz activada/);
    const input = screen.getByLabelText('Escribe lo que necesitas');
    await user.type(input, 'televisor');
    expect(input).toHaveValue('televisor');
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeEnabled();
    delete w.webkitSpeechRecognition;
  });
});
