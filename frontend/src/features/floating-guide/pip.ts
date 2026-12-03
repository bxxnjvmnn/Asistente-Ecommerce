import { BRAND } from '@pausa/shared';
import { create } from 'zustand';

/**
 * Document Picture-in-Picture (Chrome/Edge de escritorio 116+).
 * Abre una ventana flotante con HTML interactivo (no video) que queda sobre las demás
 * ventanas del navegador mientras la persona navega por la tienda.
 *
 * Límites (obligatorios): la ventana NO puede leer ni controlar la página de la tienda,
 * su carrito, formularios, sesión ni precio final. El avance lo confirma la persona.
 */
interface DocumentPictureInPicture {
  requestWindow(options?: { width?: number; height?: number; disallowReturnToOpener?: boolean; preferInitialWindowPlacement?: boolean }): Promise<Window>;
  window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPicture;
  }
}

export function isPipSupported(): boolean {
  return typeof window !== 'undefined' && 'documentPictureInPicture' in window && Boolean(window.documentPictureInPicture);
}

interface PipState {
  win: Window | null;
  error: string | null;
  /** La persona cerró la ventana flotante y la guía volvió a PAUSA. */
  restored: boolean;
  set: (p: Partial<PipState>) => void;
}

export const usePip = create<PipState>()((set) => ({ win: null, error: null, restored: false, set: (p) => set(p) }));

/** Copia hojas de estilo (Tailwind incluido) y clases de accesibilidad a la ventana flotante. */
export function copyStyles(target: Window): void {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((r) => r.cssText).join('\n');
      const style = target.document.createElement('style');
      style.textContent = css;
      target.document.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = target.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        target.document.head.appendChild(link);
      }
    }
  }
  syncHtmlAttributes(target);
}

export function syncHtmlAttributes(target: Window): void {
  const src = document.documentElement;
  const dst = target.document.documentElement;
  dst.className = src.className;
  dst.lang = src.lang || 'es-CL';
  dst.style.cssText = src.style.cssText;
  target.document.body.className = 'bg-cloud';
}

/** Debe llamarse directamente desde un clic (requiere gesto del usuario). */
export async function openPipWindow(title: string = BRAND.guideName): Promise<Window | null> {
  const api = window.documentPictureInPicture;
  if (!api) {
    usePip.getState().set({ error: 'Tu navegador no permite ventanas flotantes.' });
    return null;
  }
  if (api.window) return api.window;
  try {
    const win = await api.requestWindow({ width: 380, height: 560 });
    win.document.title = title;
    copyStyles(win);
    win.addEventListener('pagehide', () => {
      // Al cerrarse, la guía se restaura dentro de PAUSA.
      usePip.getState().set({ win: null, restored: true });
    });
    usePip.getState().set({ win, error: null, restored: false });
    return win;
  } catch (err) {
    const msg =
      err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'El navegador no permitió abrir la ventana flotante. Presiona el botón otra vez.'
        : 'No se pudo abrir la ventana flotante. La guía queda disponible dentro de PAUSA.';
    usePip.getState().set({ error: msg });
    return null;
  }
}

export function closePipWindow(): void {
  const win = usePip.getState().win;
  win?.close();
  usePip.getState().set({ win: null });
}
