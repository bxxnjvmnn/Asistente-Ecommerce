import { useEffect } from 'react';
import { useGuide } from '../../store/guide';

/**
 * Sincroniza la etapa de la guía con una ventana convencional (alternativa cuando no hay
 * Picture-in-Picture). Solo se comparte el número de paso: no hay datos personales.
 */
export function useGuideSync(): void {
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('pausa-guide');
    let applying = false;
    ch.onmessage = (e: MessageEvent<{ stepIndex: number; finished: boolean; active: boolean }>) => {
      const s = useGuide.getState();
      if (!s.active && !e.data.active) return;
      applying = true;
      if (!e.data.active) s.end();
      else if (s.guide) useGuide.setState({ stepIndex: Math.min(e.data.stepIndex, s.guide.steps.length - 1), finished: e.data.finished, view: 'step' });
      applying = false;
    };
    const unsub = useGuide.subscribe((s, prev) => {
      if (applying) return;
      if (s.stepIndex !== prev.stepIndex || s.finished !== prev.finished || s.active !== prev.active) {
        ch.postMessage({ stepIndex: s.stepIndex, finished: s.finished, active: s.active });
      }
    });
    return () => {
      unsub();
      ch.close();
    };
  }, []);
}
