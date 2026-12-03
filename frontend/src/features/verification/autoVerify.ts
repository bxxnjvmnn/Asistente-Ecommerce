import { DEFAULT_VERIFY_PLAN, findMerchantByUrl, nextToVerify, type RankedProduct } from '@pausa/shared';
import { useEffect } from 'react';
import { ApiRequestError, verifyPrice } from '../../services/api';
import { useHealth } from '../../store/health';
import { useSearch } from '../../store/search';
import { rankFrom } from '../recommendations/useRanked';

/**
 * Verificación automática de las mejores alternativas en su ficha individual.
 *
 * ANTICIPADA: empieza mientras la búsqueda sigue en curso, apenas hay alternativas suficientes
 * (3 recomendables y 2 tiendas terminadas; reglas en shared/src/verify/plan.ts). Si después llegan
 * mejores alternativas desde tiendas lentas, también se revisan, dentro del máximo de créditos.
 *
 * - No bloquea: los resultados se muestran marcados "Confirmando…" o "Precio leído en la lista".
 * - Créditos acotados: como máximo 5 fichas por búsqueda + 1 por precio anormalmente bajo, nunca la misma
 *   ficha dos veces (y el servidor guarda 10 min las ya leídas).
 * - Lo que no se puede comprobar queda "Pendiente de confirmación": nunca se completa.
 */

const PLAN = DEFAULT_VERIFY_PLAN;
const CONCURRENCY = 3;

let run: { searchId: number; promise: Promise<void>; ctrl: AbortController } | null = null;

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
    if (!signal.aborted) useSearch.getState().setVerifying(p.id, false);
  }
}

/** Espera el próximo cambio del estado de la búsqueda (llega un producto, termina una tienda o una ficha). */
function nextChange(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const unsub = useSearch.subscribe(() => {
      unsub();
      resolve();
    });
    signal.addEventListener('abort', () => {
      unsub();
      resolve();
    }, { once: true });
  });
}

function startLoop(searchId: number): Promise<void> {
  const ctrl = new AbortController();
  const attempted = new Set<string>();
  const outliersAttempted = new Set<string>();
  // Al ampliar una búsqueda, las fichas ya revisadas no se repiten.
  for (const id of Object.keys(useSearch.getState().verifications)) attempted.add(id);
  let inflight = 0;
  let started = false;

  const promise = (async () => {
    for (;;) {
      const s = useSearch.getState();
      if (ctrl.signal.aborted || s.searchId !== searchId) return;
      const ranked = rankFrom(s);
      const searchDone = s.status !== 'loading';
      const plan = nextToVerify({ ranked, attempted, outliersAttempted, searchDone, finishedStores: s.progress.filter((p) => p.state !== 'pending').length }, PLAN);
      const todo = [...plan.ids.map((id) => ({ id, outlier: false })), ...plan.outliers.map((id) => ({ id, outlier: true }))].slice(0, Math.max(0, CONCURRENCY - inflight));
      for (const { id, outlier } of todo) {
        const r = ranked.find((x) => x.product.id === id)!;
        attempted.add(id);
        if (outlier) outliersAttempted.add(id);
        inflight++;
        started = true;
        useSearch.getState().setAutoVerify({ status: 'running', checked: Object.keys(useSearch.getState().verifications).length, planned: Math.max(PLAN.top, attempted.size) });
        void verifyOne(r, ctrl.signal).finally(() => {
          inflight--;
          if (!ctrl.signal.aborted && useSearch.getState().searchId === searchId) {
            const st = useSearch.getState();
            st.setAutoVerify({ status: 'running', checked: Object.keys(st.verifications).length, planned: Math.max(PLAN.top, attempted.size) });
          }
        });
      }
      if (searchDone && inflight === 0 && todo.length === 0) break;
      if (s.status === 'error') break;
      await nextChange(ctrl.signal);
    }
    const s = useSearch.getState();
    if (!ctrl.signal.aborted && s.searchId === searchId && started) {
      s.setAutoVerify({ status: 'done', checked: Object.keys(s.verifications).length, planned: s.autoVerify.planned });
    }
  })();
  run = { searchId, promise, ctrl };
  return promise;
}

function enabled(): boolean {
  return (useHealth.getState().health?.limits.autoVerifyTop ?? 0) > 0;
}

/** Verificación de la búsqueda actual (la inicia si hace falta). Resuelve cuando ya no queda nada por revisar. */
export function ensureAutoVerify(): Promise<void> {
  const s = useSearch.getState();
  if (!enabled() || !s.searchId || s.status === 'idle') return Promise.resolve();
  if (run?.searchId === s.searchId) return run.promise;
  run?.ctrl.abort();
  return startLoop(s.searchId);
}

/** Cancela la verificación en curso (nueva búsqueda o búsqueda descartada). */
export function cancelAutoVerify() {
  run?.ctrl.abort();
  run = null;
}

/** Montado una vez (MainLayout): cada búsqueda nueva inicia su verificación anticipada. */
export function useAutoVerify() {
  const searchId = useSearch((s) => s.searchId);
  const status = useSearch((s) => s.status);
  const top = useHealth((s) => s.health?.limits.autoVerifyTop ?? 0);
  useEffect(() => {
    if (!searchId || top <= 0) return;
    if (run?.searchId !== searchId) cancelAutoVerify();
    if (status !== 'idle') void ensureAutoVerify();
  }, [searchId, status, top]);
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
