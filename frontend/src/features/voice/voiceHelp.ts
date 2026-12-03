import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useAnnouncer } from '../../store/announcer';
import { usePreferences } from '../../store/preferences';
import { useSearch } from '../../store/search';
import { announce, isSynthesisSupported, speak, stopSpeaking, useVoice } from './speech';

/**
 * AYUDA POR VOZ: un solo botón para que una persona con baja visión pueda escuchar lo que muestra la página,
 * con la voz del navegador (Web Speech; sin servicios de pago, sin grabar nada).
 *
 * Activada = `readAloud` + `repeatInstructions` (preferencias existentes). Además, mientras está activa:
 * - al cambiar de página lee el título y la descripción de la página;
 * - lee las alertas visibles;
 * - en el modo exploración, lee cuántos productos encontró;
 * - al llegar con el TECLADO (Tab) a un botón, enlace o campo, lee su nombre.
 *
 * No reemplaza a un lector de pantalla (VoiceOver, NVDA, TalkBack). Quien usa uno no necesita activarla.
 */

export const VOICE_HELP_ON =
  'Ayuda por voz activada. Leeré en voz alta las respuestas, los resultados, cada página que abras y los botones a los que llegues con la tecla Tab. Para desactivarla, usa el mismo botón, arriba de la página.';
export const VOICE_HELP_OFF = 'Ayuda por voz desactivada.';

export function useVoiceHelpEnabled(): boolean {
  return usePreferences((s) => s.readAloud);
}

export function setVoiceHelp(on: boolean): void {
  const prefs = usePreferences.getState();
  if (on) {
    prefs.set({ readAloud: true, repeatInstructions: true });
    speak(VOICE_HELP_ON);
  } else {
    prefs.set({ readAloud: false, repeatInstructions: false });
    stopSpeaking();
    speak(VOICE_HELP_OFF);
  }
}

/** Título de la página + su primer párrafo descriptivo (lo que ya se ve escrito; no se inventa nada). */
export function pageIntro(root: ParentNode = document): string {
  const main = root.querySelector('#contenido') ?? root;
  const h1 = main.querySelector('h1');
  if (!h1) return '';
  const title = clean(h1.textContent);
  const next = h1.nextElementSibling;
  const desc = next?.tagName === 'P' ? clean(next.textContent) : '';
  const search = main.querySelector('#pausa-search') ? ' Escribe lo que buscas en el cuadro de búsqueda y presiona Enter.' : '';
  return `${title}.${desc ? ` ${desc}` : ''}${search}`;
}

const ROLE_NAMES: Record<string, string> = { button: 'botón', link: 'enlace', textbox: 'campo de texto', checkbox: 'casilla', combobox: 'lista', radio: 'opción', switch: 'interruptor' };

/** Nombre accesible simplificado + tipo de control, para leerlo al llegar con el teclado. */
export function describeControl(el: Element): string | null {
  const tag = el.tagName;
  const type = (el.getAttribute('type') ?? '').toLowerCase();
  const role =
    el.getAttribute('role') ??
    (tag === 'BUTTON' || tag === 'SUMMARY' ? 'button' : tag === 'A' && el.hasAttribute('href') ? 'link' : tag === 'SELECT' ? 'combobox' : tag === 'TEXTAREA' ? 'textbox' : tag === 'INPUT' ? (type === 'checkbox' ? 'checkbox' : type === 'radio' ? 'radio' : type === 'range' ? 'slider' : 'textbox') : null);
  if (!role || !(role in ROLE_NAMES || role === 'slider')) return null;
  const doc = el.ownerDocument;
  const labelledBy = el.getAttribute('aria-labelledby');
  const label =
    el.getAttribute('aria-label') ??
    (labelledBy ? labelledBy.split(/\s+/).map((id) => doc.getElementById(id)?.textContent ?? '').join(' ') : null) ??
    (el.id ? doc.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent : null) ??
    (el.closest('label')?.textContent || null) ??
    (tag === 'INPUT' || tag === 'TEXTAREA' ? null : el.textContent) ??
    el.getAttribute('placeholder') ??
    el.getAttribute('title');
  const name = clean(label ?? el.getAttribute('placeholder') ?? el.getAttribute('title'));
  if (!name) return null;
  const pressed = el.getAttribute('aria-pressed');
  const checkable = role === 'checkbox' || role === 'radio' || role === 'switch';
  const checked = checkable ? (el.getAttribute('aria-checked') ?? String((el as HTMLInputElement).checked === true)) : null;
  const expanded = el.getAttribute('aria-expanded');
  const on = pressed ?? checked;
  const state = on === 'true' ? ', activado' : on === 'false' ? ', desactivado' : expanded === 'true' ? ', abierto' : expanded === 'false' ? ', cerrado' : '';
  const value = role === 'textbox' && (el as HTMLInputElement).value ? `. Escrito: ${(el as HTMLInputElement).value}` : '';
  return `${name.slice(0, 160)}, ${role === 'slider' ? 'control deslizante' : ROLE_NAMES[role]}${state}${value}`;
}

function clean(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

/** Se monta una vez en el diseño principal. */
export function useVoiceHelp(): void {
  const on = useVoiceHelpEnabled();
  const { pathname } = useLocation();
  const prevPath = useRef(pathname);

  // Página nueva: leer título y descripción (después de que React la dibuje).
  useEffect(() => {
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;
    if (!on) return;
    const t = window.setTimeout(() => {
      const intro = pageIntro();
      if (intro) speak(intro);
    }, 150);
    return () => window.clearTimeout(t);
  }, [pathname, on]);

  // Alertas visibles: se leen si no hay otra lectura en curso (la respuesta del asistente ya las incluye).
  useEffect(() => {
    if (!on) return;
    return useAnnouncer.subscribe((s, prev) => {
      if (!s.alert || s.alert.id === prev.alert?.id) return;
      const busy = isSynthesisSupported() && (window.speechSynthesis.speaking || window.speechSynthesis.pending);
      if (!busy) speak(s.alert.text);
    });
  }, [on]);

  // Modo exploración: no hay asistente que conteste, así que se informa el resultado.
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  useEffect(() => {
    if (!on) return;
    return useSearch.subscribe((s, prev) => {
      if (pathRef.current !== '/explorar' || prev.status !== 'loading' || s.status === 'loading') return;
      if (s.status === 'done') announce(s.products.length ? `Encontré ${s.products.length} ${s.products.length === 1 ? 'producto' : 'productos'}. Usa la tecla Tab para recorrerlos, o el botón Escuchar de cada uno.` : 'No encontré productos. Prueba con otras palabras.');
      else if (s.status === 'error' && s.error) announce(s.error.message);
    });
  }, [on]);

  // Teclado: al llegar con Tab a un control, decir su nombre. No con el mouse ni mientras se dicta.
  useEffect(() => {
    if (!on) return;
    function onFocus(e: FocusEvent) {
      const el = e.target as Element | null;
      if (!el || typeof el.matches !== 'function') return;
      let visible = true;
      try {
        visible = el.matches(':focus-visible');
      } catch {
        /* navegador sin :focus-visible */
      }
      if (!visible || useVoice.getState().listening) return;
      const text = describeControl(el);
      if (text) speak(text, { remember: false });
    }
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, [on]);
}
