import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { usePreferences } from '../store/preferences';

export const SHORTCUTS = [
  { keys: '/', description: 'Ir al buscador' },
  { keys: 'Alt + 1', description: 'Inicio' },
  { keys: 'Alt + 2', description: 'Explorar productos' },
  { keys: 'Alt + 3', description: 'Mis comparaciones' },
  { keys: 'Alt + 4', description: 'Comprar seguro' },
  { keys: 'Alt + 5', description: 'Accesibilidad' },
  { keys: 'Esc', description: 'Cerrar ventanas de diálogo' },
];

/** Atajos de teclado opcionales (se activan en Accesibilidad). No interfieren al escribir. */
export function useShortcuts(): void {
  const enabled = usePreferences((s) => s.keyboardShortcuts);
  const navigate = useNavigate();
  useEffect(() => {
    if (!enabled) return;
    const routes = ['/', '/explorar', '/comparar', '/comprar-seguro', '/accesibilidad'];
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === '/' && !typing) {
        const input = document.getElementById('pausa-search') as HTMLInputElement | null;
        if (input) {
          e.preventDefault();
          input.focus();
        }
      }
      if (e.altKey && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        navigate(routes[Number(e.key) - 1]);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, navigate]);
}
