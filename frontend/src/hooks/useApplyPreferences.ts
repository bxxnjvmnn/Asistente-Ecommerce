import { useEffect } from 'react';
import { usePreferences } from '../store/preferences';

/** Aplica PAUSA Access al documento: las preferencias cambian realmente la interfaz. */
export function useApplyPreferences(): void {
  const p = usePreferences();
  useEffect(() => {
    const html = document.documentElement;
    html.style.setProperty('--font-scale', String(p.fontScale));
    html.classList.toggle('a11y-contrast', p.highContrast);
    html.classList.toggle('a11y-large-buttons', p.largeButtons);
    html.classList.toggle('a11y-large-text', p.fontScale > 1);
    html.classList.toggle('a11y-reduce-motion', p.reduceMotion);
    html.classList.toggle('a11y-readable', p.readableFont);
  }, [p.fontScale, p.highContrast, p.largeButtons, p.reduceMotion, p.readableFont]);
}
