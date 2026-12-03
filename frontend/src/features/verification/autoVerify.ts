import { findMerchantByUrl, type RankedProduct } from '@pausa/shared';
import { useEffect } from 'react';
import { ApiRequestError, verifyPrice } from '../../services/api';
import { useHealth } from '../../store/health';
import { useSearch } from '../../store/search';
import { rankFrom } from '../recommendations/useRanked';

/**
 * Verificación automática: después de una búsqueda real, PAUSA revisa la ficha individual de las
 * mejores alternativas (por defecto 3) antes de presentar la recomendación definitiva.
 *
 * - No bloquea: los resultados ya se muestran mientras tanto, marcados como "Confirmando…".
 * - Créditos acotados: como máximo `top + 2` fichas por búsqueda (si una sale agotada u otra
 *   variante, se revisa la siguiente), con caché en el servidor; las fichas ya leídas durante la
 *   búsqueda no vuelven a gastar crédito.
 * - Lo que no se puede comprobar queda "Pendiente de confirmación": nunca se completa.
 */

const EXTRA = 2;
const CONCURRENCY = 2;

let run: { key: string; promise: Promise<void>; ctrl: AbortController } | null = null;

function runKey(): string | null {
  const s = useSearch.getState();
  if (s.status !== 'done' || s.mode !== 'firecrawl' || !s.fetchedAt) return null;
  return `${s.fetchedAt}|${s.criteria?.query ?? ''}`;
}

function candidates(top: number, attempted: Set<string>): RankedProduct[] {
  const s = useSearch.getState();
  return rankFrom(s)
    .filter((r) => !r.excludedReason)
    .slice(0, top)
    .filter((r) => !attempted.has(r.product.id) && !s.verifications[r.product.id] && r.product.sourceType === 'firecrawl');
}

async function verifyOne(r: RankedProduct, signal: AbortSignal): Promise<void> {
  const st = useSearch.getState();
  const p = r.product;
  if (!p.productUrl) return st.markPending(p.id, 'La tienda no entregó un enlace a la ficha. Confirma el precio en la tienda.');
  if (!findMerchantByUrl(p.productUrl)) {
    return st.markPending(p.id, `PAUSA solo revisa fichas de comercios de su registro. Confirma el precio y el stock directamente en ${p.merchant.name}.`);
  }
  st.setVerifying(p.id, true);
  try {
    const check = await verifyPrice(p.productUrl, p.price, signal);
    if (!signal.aborted) useSearch.getState().applyPriceCheck(p.id, check);
  } catch (e) {
    if (signal.aborted) return;
    const reason =
      e instanceof ApiRequestError && e.code === 'not_product_page'
        ? 'El enlace es de una lista de la tienda, no de una ficha individual. Confirma el precio en la tienda.'
        : e instanceof ApiRequestError && e.code === 'rate_limited'
          ? 'Hubo muchas confirmaciones seguidas. Puedes confirmarlo más tarde desde "Comprar con ayuda".'
          : 'No pude revisar la ficha ahora. Confirma el precio en la tienda antes de pagar.';
    useSearch.getState().markPending(p.id, reason);
  } finally {
    useSearch.getState().setVerifying(p.id, false);
  }
}

/** Inicia (o reutiliza) la verificación de la búsqueda actual. Devuelve cuando termina. */
export function ensureAutoVerify(): Promise<void> {
  const key = runKey();
  const top = useHealth.getState().health?.limits.autoVerifyTop ?? 0;
  if (!key || top <= 0) return Promise.resolve();
  if (run?.key === key) return run.promise;
  run?.ctrl.abort();
  const ctrl = new AbortController();
  const attempted = new Set<string>();
  const max = top + EXTRA;

  const promise = (async () => {
    useSearch.getState().setAutoVerify({ status: 'running', checked: 0, planned: Math.min(top, candidates(top, attempted).length) });
    for (;;) {
      if (ctrl.signal.aborted || runKey() !== key) return;
      const todo = candidates(top, attempted).slice(0, max - attempted.size);
      if (!todo.length) break;
      // Concurrencia acotada (las fichas se descargan con Firecrawl).
      for (let i = 0; i < todo.length; i += CONCURRENCY) {
        const batch = todo.slice(i, i + CONCURRENCY);
        batch.forEach((r) => attempted.add(r.product.id));
        await Promise.all(batch.map((r) => verifyOne(r, ctrl.signal)));
        if (ctrl.signal.aborted) return;
        const done = Object.keys(useSearch.getState().verifications).length;
        useSearch.getState().setAutoVerify({ status: 'running', checked: done, planned: Math.max(done, useSearch.getState().autoVerify.planned) });
      }
    }
    if (runKey() === key) {
      const s = useSearch.getState();
      useSearch.getState().setAutoVerify({ status: 'done', checked: Object.keys(s.verifications).length, planned: s.autoVerify.planned });
    }
  })();
  run = { key, promise, ctrl };
  return promise;
}

/** Cancela la verificación en curso (nueva búsqueda o búsqueda detenida). */
export function cancelAutoVerify() {
  run?.ctrl.abort();
  run = null;
}

/** Montado una vez (MainLayout): verifica cada búsqueda real terminada, en cualquier modo. */
export function useAutoVerify() {
  const status = useSearch((s) => s.status);
  const fetchedAt = useSearch((s) => s.fetchedAt);
  const mode = useSearch((s) => s.mode);
  const top = useHealth((s) => s.health?.limits.autoVerifyTop ?? 0);
  useEffect(() => {
    if (status === 'loading') cancelAutoVerify();
    if (status === 'done' && mode === 'firecrawl' && top > 0) void ensureAutoVerify();
  }, [status, fetchedAt, mode, top]);
}

/** Resumen en lenguaje sencillo de lo verificado entre las alternativas visibles. */
export function verificationSummary(ranked: RankedProduct[]): string | null {
  const s = useSearch.getState();
  const shown = ranked.slice(0, s.visibleCount || 3);
  const vs = shown.map((r) => s.verifications[r.product.id]).filter(Boolean);
  if (!vs.length) return null;
  const confirmed = vs.filter((v) => v.state === 'confirmed').length;
  const updated = vs.filter((v) => v.state === 'price_updated').length;
  const pending = shown.length - confirmed - updated;
  const parts = [
    confirmed ? `${confirmed === 1 ? 'una tiene' : `${confirmed} tienen`} el precio confirmado en la ficha de la tienda` : '',
    updated ? `${updated === 1 ? 'a una le actualicé' : `a ${updated} les actualicé`} el precio con el de la ficha` : '',
    pending > 0 ? `${pending === 1 ? 'una queda' : `${pending} quedan`} pendiente${pending === 1 ? '' : 's'} de confirmación` : '',
  ].filter(Boolean);
  return parts.length ? `Revisé las fichas: ${parts.join(', ')}.` : null;
}
