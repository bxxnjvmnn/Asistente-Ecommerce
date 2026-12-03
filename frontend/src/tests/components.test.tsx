import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../App';
import { useAssistant } from '../features/conversation/assistant';
import { usePip } from '../features/floating-guide/pip';
import { ProductCard } from '../features/search/ProductCard';
import { useVoice } from '../features/voice/speech';
import { useGuide } from '../store/guide';
import { usePreferences, DEFAULT_PREFERENCES } from '../store/preferences';
import { useSearch } from '../store/search';
import { useUi } from '../store/ui';
import { GUIDE, LAVADORAS, product, ranked } from './fixtures';
import { MemoryRouter } from 'react-router';

function streamResponse(events: unknown[]) {
  const body = events.map((e) => JSON.stringify(e)).join('\n') + '\n';
  // Se envía en dos trozos para probar el armado de líneas incompletas.
  const bytes = new TextEncoder().encode(body);
  const mid = Math.floor(bytes.length / 2);
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes.slice(0, mid));
      c.enqueue(bytes.slice(mid));
      c.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
}

function mockApi() {
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/health')) return Response.json({ status: 'ok', firecrawlConfigured: false, demoMode: true, limits: { searchLimit: 10, scrapeLimit: 5, scrapeConcurrency: 2, cacheTtlSeconds: 600 }, time: '' });
    if (url.endsWith('/api/products/search/stream')) {
      const body = JSON.parse(String(init?.body));
      const response = { mode: 'demo', query: body.query, builtQuery: null, products: LAVADORAS, sources: [], warnings: [{ code: 'demo_mode', message: 'Modo demostración' }], fetchedAt: '2026-12-02T12:00:00.000Z', incomplete: false, cached: false };
      return streamResponse([{ type: 'status', stage: 'searching', message: 'Estoy buscando productos en diferentes tiendas' }, ...LAVADORAS.map((p) => ({ type: 'product', product: p })), { type: 'done', response }]);
    }
    if (url.includes('/api/guides/')) return Response.json({ guide: GUIDE, specific: true });
    if (url.endsWith('/api/protect/analyze')) throw new TypeError('offline');
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  vi.unstubAllGlobals();
  usePreferences.setState({ ...DEFAULT_PREFERENCES });
  useSearch.getState().reset();
  useAssistant.getState().reset();
  useGuide.getState().end();
  useUi.getState().close();
  usePip.setState({ win: null, error: null, restored: false });
  useVoice.setState({ listening: false, error: null, micBlocked: false, interim: '' });
  document.documentElement.className = '';
});

describe('Página principal', () => {
  it('inicio simple: título, buscador, micrófono y menús, sin contenido extra', async () => {
    mockApi();
    renderApp();
    expect(screen.getByRole('heading', { level: 1, name: '¿Qué necesitas comprar hoy?' })).toBeInTheDocument();
    expect(screen.getByText(/Busco en varias tiendas, reviso los precios en la ficha/)).toBeInTheDocument();
    expect(screen.getByLabelText('Escribe lo que necesitas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Buscar hablando|no está disponible/ })).toBeInTheDocument();
    // Inicio simple: bajo el buscador no hay ejemplos, categorías ni tarjetas informativas.
    expect(screen.queryByRole('button', { name: /Necesito una lavadora económica/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Categorías' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '¿Cómo prefieres utilizar PAUSA?' })).not.toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    for (const n of ['Comparaciones', 'Comprar seguro', 'Accesibilidad']) expect(within(nav).getByRole('link', { name: new RegExp(n) })).toBeInTheDocument();
    // Dos modalidades en la misma plataforma.
    const modes = screen.getByRole('navigation', { name: 'Modalidad' });
    expect(within(modes).getByRole('link', { name: /Modo asistido/ })).toHaveAttribute('aria-current', 'page');
    expect(within(modes).getByRole('link', { name: /Modo exploración/ })).toBeInTheDocument();
    expect(await screen.findByText('Modo demostración: productos y precios ficticios')).toBeInTheDocument();
  });

  it('flujo asistido: pregunta presupuesto, busca y muestra 3 alternativas', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText('Escribe lo que necesitas'), 'Necesito una lavadora fácil de usar{Enter}');
    expect(await within(await screen.findByRole('log')).findByText(/¿Cuánto te gustaría gastar como máximo\?/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hasta 300 mil pesos' }));
    expect(await screen.findByRole('heading', { name: 'Alternativas recomendadas' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(within(screen.getByRole('log')).getByText(/Encontré 3 opciones de demostración/)).toBeInTheDocument();
    // Las tres están dentro del presupuesto en estos datos
    expect(screen.getAllByText(/Esta opción podría convenirte porque/).length).toBeGreaterThan(0);
  });

  it('sin resultados muestra mensaje comprensible', async () => {
    const f = mockApi();
    f.mockImplementationOnce(async () => Response.json({ status: 'ok', firecrawlConfigured: false, demoMode: true, limits: { searchLimit: 1, scrapeLimit: 1, scrapeConcurrency: 1, cacheTtlSeconds: 1 }, time: '' }));
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (input, init) => {
      if (String(input).endsWith('/stream')) return streamResponse([{ type: 'done', response: { mode: 'demo', query: 'x', builtQuery: null, products: [], sources: [], warnings: [], fetchedAt: '', incomplete: false, cached: false } }]);
      return original(input, init);
    });
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText('Escribe lo que necesitas'), 'telescopio hasta 100 mil{Enter}');
    expect(await within(await screen.findByRole('log')).findByText(/No encontré productos para/)).toBeInTheDocument();
  });

  it('error de búsqueda ofrece modo demostración', async () => {
    const f = mockApi();
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (input, init) => {
      if (String(input).endsWith('/stream')) return streamResponse([{ type: 'error', code: 'firecrawl_quota', message: 'Se agotaron los créditos del servicio de búsqueda.', demoAvailable: true }]);
      return original(input, init);
    });
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText('Escribe lo que necesitas'), 'lavadora hasta 300 mil{Enter}');
    expect(await screen.findByRole('button', { name: /Probar el modo demostración/ })).toBeInTheDocument();
  });
});

describe('Tarjeta de producto', () => {
  it('precio desconocido nunca se muestra como $0', () => {
    const r = ranked([product({ id: 'np', title: 'Lavadora sin precio', price: null })])[0];
    render(<MemoryRouter><ProductCard ranked={r} position={1} /></MemoryRouter>);
    expect(screen.getByText('Precio no informado por la tienda')).toBeInTheDocument();
    expect(screen.queryByText(/\$\s?0\b/)).not.toBeInTheDocument();
    expect(screen.getByText(/Despacho: no informado por la tienda/)).toBeInTheDocument();
  });

  it('incluye botones Escuchar, Comparar, Ver detalles y Comprar con ayuda', () => {
    render(<MemoryRouter><ProductCard ranked={ranked()[0]} position={1} /></MemoryRouter>);
    for (const n of ['Escuchar', 'Comparar', 'Ver detalles', 'Comprar con ayuda de PAUSA']) expect(screen.getByRole('button', { name: new RegExp(n) })).toBeInTheDocument();
    expect(screen.getByText(/Dato de demostración/)).toBeInTheDocument();
  });

  it('distingue vendedor externo', () => {
    const p = product({ id: 'mk', title: 'Celular', price: 1000, merchant: { id: 'demo-mercado', name: 'Mercado Andino (demo)', domain: null, isMarketplace: true }, seller: { name: 'Celumundo', type: 'marketplace_seller' } });
    render(<MemoryRouter><ProductCard ranked={ranked([p])[0]} position={1} /></MemoryRouter>);
    expect(screen.getByText('Marketplace')).toBeInTheDocument();
    expect(screen.getByText(/\(vendedor externo\)/)).toBeInTheDocument();
  });
});

describe('PAUSA Access', () => {
  it('las preferencias modifican realmente la interfaz', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/accesibilidad');
    await user.click(screen.getByRole('switch', { name: 'Alto contraste' }));
    expect(document.documentElement).toHaveClass('a11y-contrast');
    await user.click(screen.getByRole('button', { name: 'Muy grande' }));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.5');
    await user.click(screen.getByRole('switch', { name: 'Botones grandes' }));
    expect(document.documentElement).toHaveClass('a11y-large-buttons');
    expect(JSON.parse(localStorage.getItem('pausa-preferences')!).state.highContrast).toBe(true);
  });

  it('perfil "Comprender mejor" reduce las opciones', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/accesibilidad');
    await user.click(screen.getByRole('button', { name: /Comprender mejor las instrucciones/ }));
    expect(usePreferences.getState().fewerOptions).toBe(true);
  });

  it('permite borrar lo guardado', async () => {
    mockApi();
    const user = userEvent.setup();
    usePreferences.setState({ highContrast: true });
    renderApp('/accesibilidad');
    await user.click(screen.getByRole('button', { name: /Borrar todo lo guardado/ }));
    expect(usePreferences.getState().highContrast).toBe(false);
  });

  it('enlace para saltar al contenido y foco visible en navegación por teclado', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveFocus();
  });
});

describe('Guía y ventana flotante', () => {
  it('sin Document PiP ofrece la guía dentro de PAUSA', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/');
    useUi.getState().openBuy(LAVADORAS[0]);
    expect(await screen.findByText(/Tu navegador no permite ventanas flotantes/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Activar guía en PAUSA/ }));
    await waitFor(() => expect(useGuide.getState().active).toBe(true));
    const links = screen.getAllByRole('link', { name: /Abrir VITRINA\+/ });
    for (const l of links) {
      expect(l).toHaveAttribute('target', '_blank');
      expect(l).toHaveAttribute('rel', expect.stringContaining('noopener'));
    }
  });

  it('con Document PiP pide la ventana desde el clic y renderiza la guía dentro', async () => {
    mockApi();
    const pipDoc = document.implementation.createHTMLDocument('pip');
    const fakeWin = { document: pipDoc, addEventListener: vi.fn(), close: vi.fn() } as unknown as Window;
    const requestWindow = vi.fn(async () => fakeWin);
    (window as unknown as { documentPictureInPicture: unknown }).documentPictureInPicture = { requestWindow, window: null };
    const user = userEvent.setup();
    renderApp('/');
    useUi.getState().openBuy(LAVADORAS[0]);
    await user.click(await screen.findByRole('button', { name: /Activar mi asistente/ }));
    expect(requestWindow).toHaveBeenCalledWith({ width: 380, height: 560 });
    await waitFor(() => expect(pipDoc.body.textContent).toContain('Revisa el producto'));
    delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture;
  });

  it('avanza, retrocede, ayuda y situaciones; paso sensible apaga el micrófono', async () => {
    mockApi();
    const user = userEvent.setup();
    useGuide.getState().start(LAVADORAS[0], GUIDE, true);
    renderApp('/guia');
    const panel = await screen.findByRole('region', { name: 'Guía de compra de PAUSA' });
    expect(within(panel).getByText('Paso 1 de 3')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /Ya lo hice/ }));
    expect(within(panel).getByRole('heading', { name: 'Agrega el producto al carrito' })).toBeInTheDocument();
    // con confirmaciones activas, hay que marcar la lista
    expect(within(panel).getByRole('button', { name: /Ya lo hice/ })).toBeDisabled();
    await user.click(within(panel).getByRole('button', { name: /No lo encuentro/ }));
    expect(within(panel).getByText('Está debajo del precio.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Me aparece otra cosa' }));
    await user.click(within(panel).getByRole('button', { name: 'Me aparece un precio diferente' }));
    expect(within(panel).getByText(/Los precios pueden cambiar/)).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Volver a la instrucción' }));
    await user.click(within(panel).getByRole('checkbox', { name: 'Presioné el botón una vez' }));
    await user.click(within(panel).getByRole('button', { name: /Ya lo hice/ }));
    expect(within(panel).getByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument();
    await waitFor(() => expect(useVoice.getState().micBlocked).toBe(true));
    await user.click(within(panel).getByRole('button', { name: /Volver/ }));
    await waitFor(() => expect(useVoice.getState().micBlocked).toBe(false));
  });

  it('finalizar asistencia pide confirmación', async () => {
    mockApi();
    const user = userEvent.setup();
    useGuide.getState().start(LAVADORAS[0], GUIDE, true);
    renderApp('/guia');
    await user.click(await screen.findByRole('button', { name: /Finalizar asistencia/ }));
    await user.click(screen.getByRole('button', { name: 'Sí, terminar' }));
    expect(useGuide.getState().active).toBe(false);
  });
});

describe('PAUSA Protect', () => {
  it('analiza un mensaje de pago externo (con motor local si el servidor no responde)', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/comprar-seguro');
    await user.type(screen.getByLabelText('Mensaje recibido'), 'Si me transfieres directamente, puedo venderte el producto más barato');
    await user.click(screen.getByRole('button', { name: /Revisar mensaje/ }));
    expect(await screen.findByText('Señales relevantes de riesgo')).toBeInTheDocument();
    expect(screen.getByText('Pago fuera de la tienda')).toBeInTheDocument();
    expect(screen.getByText(/No escribas contraseñas, claves ni códigos aquí/)).toBeInTheDocument();
  });

  it('escenarios educativos dan retroalimentación', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/comprar-seguro');
    await user.click(screen.getByRole('button', { name: 'Pago solo dentro de la página de la tienda.' }));
    expect(screen.getByText(/Pagar con el sistema oficial deja registro/)).toBeInTheDocument();
  });

  it('advertencia en la conversación cuando piden una transferencia', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/');
    await user.type(screen.getByLabelText('Escribe lo que necesitas'), 'El vendedor me pide una transferencia a su cuenta rut{Enter}');
    expect(await screen.findByText('Señales relevantes de riesgo')).toBeInTheDocument();
  });
});

describe('Comparación', () => {
  it('muestra datos desconocidos y advierte productos de tipos distintos', async () => {
    mockApi();
    const { useCompare } = await import('../store/compare');
    useCompare.getState().setItems([LAVADORAS[0], product({ id: 'cel', title: 'Celular', category: 'tecnologia', price: 50000 })]);
    renderApp('/comparar');
    expect(screen.getByText(/Estos productos son de tipos distintos/)).toBeInTheDocument();
    expect(screen.getAllByText('No informado por la tienda').length).toBeGreaterThan(0);
  });
});

describe('Voz', () => {
  it('navegador sin reconocimiento: micrófono deshabilitado con alternativa escrita', () => {
    mockApi();
    renderApp('/');
    expect(screen.getByRole('button', { name: 'Buscar hablando no está disponible en este navegador' })).toBeDisabled();
    expect(screen.getByLabelText('Escribe lo que necesitas')).toBeEnabled();
  });

  it('permiso rechazado muestra un mensaje comprensible', async () => {
    mockApi();
    class FakeRec {
      lang = ''; interimResults = false; continuous = false; maxAlternatives = 1;
      onresult: unknown = null; onend: (() => void) | null = null; onstart: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start() { setTimeout(() => this.onerror?.({ error: 'not-allowed' }), 0); }
      stop() {} abort() {}
    }
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRec;
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Buscar hablando (micrófono)' }));
    // Primero, el consentimiento informado.
    await user.click(await screen.findByRole('button', { name: /Entiendo, activar el micrófono/ }));
    expect(await screen.findByText(/No tengo permiso para usar el micrófono/)).toBeInTheDocument();
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });

  it('reconocimiento exitoso envía la transcripción a la conversación', async () => {
    mockApi();
    class FakeRec {
      lang = ''; interimResults = false; continuous = false; maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onstart: (() => void) | null = null; onerror = null;
      start() {
        expect(this.lang).toBe('es-CL');
        setTimeout(() => {
          this.onstart?.();
          const res = Object.assign([{ transcript: 'Necesito una lavadora' }], { isFinal: true });
          this.onresult?.({ resultIndex: 0, results: [res] });
          this.onend?.();
        }, 0);
      }
      stop() {} abort() {}
    }
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRec;
    const user = userEvent.setup();
    renderApp('/');
    usePreferences.setState({ voiceConsent: true });
    await user.click(screen.getByRole('button', { name: 'Buscar hablando (micrófono)' }));
    expect(await within(await screen.findByRole('log')).findByText(/¿Cuánto te gustaría gastar como máximo\?/)).toBeInTheDocument();
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });

  it('el micrófono no se enciende sin consentimiento; "Prefiero escribir" lo mantiene apagado', async () => {
    mockApi();
    let started = 0;
    class FakeRec {
      lang = ''; interimResults = false; continuous = false; maxAlternatives = 1;
      onresult = null; onend = null; onstart = null; onerror = null;
      start() { started++; }
      stop() {} abort() {}
    }
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRec;
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Buscar hablando (micrófono)' }));
    expect(await screen.findByText(/el audio se envía a los servicios de Google/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Prefiero escribir/ }));
    expect(started).toBe(0);
    expect(usePreferences.getState().voiceConsent).toBe(false);
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });
});
