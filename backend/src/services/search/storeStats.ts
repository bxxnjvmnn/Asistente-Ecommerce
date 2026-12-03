import { findMerchantByUrl } from '@pausa/shared';

/**
 * Registro TEMPORAL del rendimiento de cada comercio (en memoria, se pierde al reiniciar).
 *
 * Sirve para decidir el ORDEN y qué tiendas entran en la búsqueda rápida. Nunca excluye una tienda
 * para siempre:
 * - los datos caducan (`ttlMs`, 1 hora): una tienda lenta vuelve a su tiempo de referencia;
 * - un error aislado no cambia nada; solo 2 fallas SEGUIDAS la dejan fuera de la búsqueda rápida
 *   durante `cooldownMs` (10 min) y la búsqueda ampliada la sigue consultando;
 * - en la búsqueda ampliada se mide de nuevo: si responde rápido, vuelve a la rápida.
 */

export type PageResult = 'ok' | 'empty' | 'error' | 'timeout';

export interface StoreStat {
  key: string;
  /** Tiempo de respuesta observado (media móvil, ms). */
  latencyMs: number | null;
  samples: number;
  ok: number;
  empty: number;
  errors: number;
  timeouts: number;
  consecutiveFailures: number;
  /** Productos válidos por página (media móvil). */
  productsAvg: number | null;
  /** Fichas revisadas con datos legibles / fichas revisadas. */
  verifyOk: number;
  verifyTotal: number;
  lastSeen: number;
  lastFailure: number | null;
}

export interface StoreStatsOptions {
  ttlMs?: number;
  cooldownMs?: number;
  now?: () => number;
}

const ALPHA = 0.4;

export class StoreStats {
  private readonly map = new Map<string, StoreStat>();
  private readonly ttlMs: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(opts: StoreStatsOptions = {}) {
    this.ttlMs = opts.ttlMs ?? 60 * 60 * 1000;
    this.cooldownMs = opts.cooldownMs ?? 10 * 60 * 1000;
    this.now = opts.now ?? Date.now;
  }

  /** Comercio del registro (falabella, lider…) o, si no se conoce, el dominio. */
  static keyFor(url: string): string {
    try {
      return findMerchantByUrl(url)?.id ?? new URL(url).hostname;
    } catch {
      return url;
    }
  }

  private fresh(key: string): StoreStat {
    const cur = this.map.get(key);
    if (cur && this.now() - cur.lastSeen <= this.ttlMs) return cur;
    const s: StoreStat = { key, latencyMs: null, samples: 0, ok: 0, empty: 0, errors: 0, timeouts: 0, consecutiveFailures: 0, productsAvg: null, verifyOk: 0, verifyTotal: 0, lastSeen: this.now(), lastFailure: null };
    this.map.set(key, s);
    if (this.map.size > 300) this.map.delete(this.map.keys().next().value!);
    return s;
  }

  get(key: string): StoreStat | null {
    const s = this.map.get(key);
    return s && this.now() - s.lastSeen <= this.ttlMs ? s : null;
  }

  recordPage(url: string, r: { ms: number; result: PageResult; products: number }): void {
    const s = this.fresh(StoreStats.keyFor(url));
    s.lastSeen = this.now();
    s.samples++;
    // Un tiempo agotado también cuenta: la próxima vez esa tienda se pide al final.
    s.latencyMs = s.latencyMs === null ? r.ms : Math.round(s.latencyMs * (1 - ALPHA) + r.ms * ALPHA);
    if (r.result === 'ok') s.ok++;
    if (r.result === 'empty') s.empty++;
    if (r.result === 'error') s.errors++;
    if (r.result === 'timeout') s.timeouts++;
    if (r.result === 'ok' || r.result === 'empty') s.consecutiveFailures = 0;
    else {
      s.consecutiveFailures++;
      s.lastFailure = this.now();
    }
    if (r.result !== 'error' && r.result !== 'timeout') s.productsAvg = s.productsAvg === null ? r.products : s.productsAvg * (1 - ALPHA) + r.products * ALPHA;
  }

  /** Revisión de una ficha: ¿la tienda publicó datos legibles (precio) en su ficha? */
  recordVerification(url: string, readable: boolean): void {
    const s = this.fresh(StoreStats.keyFor(url));
    s.lastSeen = this.now();
    s.verifyTotal++;
    if (readable) s.verifyOk++;
  }

  /** Tiempo esperado: lo medido, o el tiempo de referencia mientras no haya mediciones. */
  expectedMs(url: string, referenceMs: number | undefined, fallbackMs: number): number {
    return this.get(StoreStats.keyFor(url))?.latencyMs ?? referenceMs ?? fallbackMs;
  }

  /** 2 fallas seguidas recientes: fuera de la búsqueda rápida por un rato (no de la ampliada). */
  coolingDown(url: string): boolean {
    const s = this.get(StoreStats.keyFor(url));
    return Boolean(s && s.consecutiveFailures >= 2 && s.lastFailure !== null && this.now() - s.lastFailure < this.cooldownMs);
  }

  snapshot(): (StoreStat & { verifyRate: number | null; coolingDown: boolean })[] {
    const now = this.now();
    return [...this.map.values()]
      .filter((s) => now - s.lastSeen <= this.ttlMs)
      .map((s) => ({ ...s, productsAvg: s.productsAvg === null ? null : Math.round(s.productsAvg * 10) / 10, verifyRate: s.verifyTotal ? Math.round((s.verifyOk / s.verifyTotal) * 100) / 100 : null, coolingDown: s.consecutiveFailures >= 2 && s.lastFailure !== null && now - s.lastFailure < this.cooldownMs }))
      .sort((a, b) => (a.latencyMs ?? 1e9) - (b.latencyMs ?? 1e9));
  }
}
