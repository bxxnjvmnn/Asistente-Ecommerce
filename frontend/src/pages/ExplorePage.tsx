import { CATEGORIES, categoryLabel, filterProducts, formatCLP, groupSameProduct, sortByPrice, type RankedProduct } from '@pausa/shared';
import { Layers, Loader2, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryIcon } from '../features/search/CategoryIcon';
import { ProductCard } from '../features/search/ProductCard';
import { useRanked } from '../features/recommendations/useRanked';
import { MicButton } from '../features/voice/VoiceControls';
import { StoreProgressList } from '../features/search/StoreProgressList';
import { SourceSwitch } from '../features/search/SourceSwitch';
import { ExtendSearchButton, ScopeSwitch } from '../features/search/ExtendSearch';
import { AutoVerifyStatus } from '../features/verification/AutoVerifyStatus';
import { usePreferences } from '../store/preferences';
import { useSearch } from '../store/search';
import { useUi } from '../store/ui';

type Sort = 'recommended' | 'price_asc' | 'price_desc' | 'total_asc';
const FEATURE_OPTIONS = ['botones físicos', 'letras grandes'];

/** Modo exploración: todos los resultados válidos, con filtros que no gastan créditos. */
export function ExplorePage() {
  const { status, statusMessage, products, run, criteria, mode } = useSearch();
  const ranked = useRanked();
  const prefs = usePreferences();
  const openBuy = useUi((s) => s.openBuy);
  const [text, setText] = useState(criteria?.query ?? '');
  const [merchants, setMerchants] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [freeShipping, setFreeShipping] = useState(false);
  const [onlyConfirmed, setOnlyConfirmed] = useState(false);
  const [hideUnavailable, setHideUnavailable] = useState(true);
  const [includeUnknown, setIncludeUnknown] = useState(true);
  const [sort, setSort] = useState<Sort>('recommended');
  const [grouped, setGrouped] = useState(false);
  const [showFilters, setShowFilters] = useState(!prefs.fewerOptions);

  const merchantOptions = useMemo(() => Array.from(new Map(products.map((p) => [p.merchant.id, p.merchant.name])).entries()), [products]);
  const categoryOptions = useMemo(() => Array.from(new Set(products.map((p) => p.category ?? 'otros'))), [products]);
  const featureOptions = useMemo(() => Array.from(new Set([...FEATURE_OPTIONS, ...(criteria?.requiredFeatures ?? [])])), [criteria]);

  const filtered: RankedProduct[] = useMemo(() => {
    const allowed = new Set(
      filterProducts(products, {
        merchants,
        categories,
        priceMin: priceMin ? Number(priceMin.replace(/\D/g, '')) : null,
        priceMax: priceMax ? Number(priceMax.replace(/\D/g, '')) : null,
        features,
        includeUnknownPrice: includeUnknown,
      })
        .filter((p) => !freeShipping || p.shippingCost === 0)
        .map((p) => p.id),
    );
    const list = ranked
      .filter((r) => allowed.has(r.product.id))
      .filter((r) => !onlyConfirmed || r.verification?.state === 'confirmed' || r.verification?.state === 'price_updated')
      .filter((r) => !hideUnavailable || (r.product.availability !== 'out_of_stock' && r.verification?.state !== 'other_product' && r.verification?.state !== 'page_missing'));
    if (sort === 'recommended') return list;
    // Total = precio + despacho, solo si ambos se conocen; los demás quedan al final (nunca se estiman).
    if (sort === 'total_asc') return [...list].sort((a, b) => (a.totalCost ?? Infinity) - (b.totalCost ?? Infinity));
    const byId = new Map(list.map((r) => [r.product.id, r]));
    return sortByPrice(list.map((r) => r.product), sort === 'price_asc' ? 'asc' : 'desc').map((p) => byId.get(p.id)!);
  }, [ranked, products, merchants, categories, priceMin, priceMax, features, freeShipping, includeUnknown, sort, onlyConfirmed, hideUnavailable]);

  const groups = useMemo(() => groupSameProduct(filtered.map((r) => r.product)).filter((g) => g.merchantCount > 1), [filtered]);

  function toggle(list: string[], set: (v: string[]) => void, v: string) {
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  }
  function doSearch(q: string) {
    if (q.trim().length < 2) return;
    setMerchants([]);
    setCategories([]);
    void run({ query: q.trim() });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-2 rounded-full bg-teal-light/25 px-3 py-1 text-sm font-semibold text-petrol">Modo exploración</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-petrol sm:text-4xl">Explorar productos</h1>
        <p className="max-w-3xl text-slate-700">Todos los resultados válidos de varias tiendas, con filtros, orden y comparación del mismo producto entre comercios. Los filtros no hacen una búsqueda nueva. Si prefieres que PAUSA te guíe, usa el modo asistido.</p>
      </header>

      <form
        role="search"
        aria-label="Buscar en modo exploración"
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          doSearch(text);
        }}
      >
        <label htmlFor="pausa-search" className="sr-only">
          Producto a buscar
        </label>
        <input id="pausa-search" className="input flex-1 text-lg" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="¿Qué producto buscas?" />
        {prefs.voiceSearch && (
          <MicButton
            size="md"
            onResult={(t) => {
              setText(t);
              doSearch(t);
            }}
          />
        )}
        <button className="btn-primary" type="submit">
          <Search aria-hidden className="h-5 w-5" /> Buscar
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <SourceSwitch />
        <ScopeSwitch />
      </div>
      {status !== 'idle' && <AutoVerifyStatus />}
      <ExtendSearchButton />

      {status === 'idle' && (
        <section aria-labelledby="catalogo-titulo">
          <h2 id="catalogo-titulo" className="text-xl font-bold text-petrol">
            Catálogo por categoría
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {CATEGORIES.filter((c) => c.sampleQuery).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="card tap flex w-full flex-col items-start gap-2 p-4 text-left hover:border-teal-dark"
                  onClick={() => {
                    setText(c.sampleQuery);
                    void run({ query: c.sampleQuery, category: c.id });
                  }}
                >
                  <CategoryIcon id={c.id} />
                  <span className="font-bold text-petrol">{c.label}</span>
                  <span className="text-sm text-slate-600">Ej.: {c.sampleQuery}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {status === 'loading' && (
        <div className="card p-4">
          <p role="status" aria-live="polite" className="flex items-center gap-3 font-semibold text-petrol">
            <Loader2 aria-hidden className="h-6 w-6 animate-spin" /> {statusMessage}… {products.length > 0 && `(${products.length} encontrados hasta ahora)`}
          </p>
          <StoreProgressList compact />
        </div>
      )}

      {products.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <aside aria-label="Filtros" className="space-y-4">
            <button type="button" className="btn-secondary w-full lg:hidden" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
              <SlidersHorizontal aria-hidden className="h-5 w-5" /> {showFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
            </button>
            <div className={`${showFilters ? 'block' : 'hidden'} card space-y-5 p-4 lg:block`}>
              <p className="text-sm text-slate-600">Los filtros se aplican sobre estos resultados, sin una búsqueda nueva.</p>
              <fieldset>
                <legend className="label">Tienda</legend>
                {merchantOptions.map(([id, name]) => (
                  <label key={id} className="flex min-h-11 items-center gap-3">
                    <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={merchants.includes(id)} onChange={() => toggle(merchants, setMerchants, id)} />
                    {name}
                  </label>
                ))}
              </fieldset>
              {categoryOptions.length > 1 && (
                <fieldset>
                  <legend className="label">Categoría</legend>
                  {categoryOptions.map((c) => (
                    <label key={c} className="flex min-h-11 items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={categories.includes(c)} onChange={() => toggle(categories, setCategories, c)} />
                      {categoryLabel(c)}
                    </label>
                  ))}
                </fieldset>
              )}
              <fieldset className="space-y-2">
                <legend className="label">Precio (pesos)</legend>
                <label className="block">
                  <span className="text-sm">Desde</span>
                  <input className="input" inputMode="numeric" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} placeholder="0" />
                </label>
                <label className="block">
                  <span className="text-sm">Hasta</span>
                  <input className="input" inputMode="numeric" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} placeholder={criteria?.budgetMax ? String(criteria.budgetMax) : 'Sin límite'} />
                </label>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={includeUnknown} onChange={(e) => setIncludeUnknown(e.target.checked)} />
                  Incluir productos sin precio informado
                </label>
              </fieldset>
              <fieldset>
                <legend className="label">Características</legend>
                {featureOptions.map((f) => (
                  <label key={f} className="flex min-h-11 items-center gap-3">
                    <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={features.includes(f)} onChange={() => toggle(features, setFeatures, f)} />
                    {f[0].toUpperCase() + f.slice(1)} (según la tienda)
                  </label>
                ))}
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={freeShipping} onChange={(e) => setFreeShipping(e.target.checked)} />
                  Despacho gratis informado
                </label>
              </fieldset>
              <fieldset>
                <legend className="label">Confirmación</legend>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={onlyConfirmed} onChange={(e) => setOnlyConfirmed(e.target.checked)} />
                  Solo con precio confirmado en la ficha
                </label>
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-teal-dark" checked={hideUnavailable} onChange={(e) => setHideUnavailable(e.target.checked)} />
                  Ocultar agotados y otras variantes
                </label>
              </fieldset>
            </div>
          </aside>

          <section aria-labelledby="explorar-resultados" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="explorar-resultados" className="text-xl font-bold text-petrol" aria-live="polite">
                {filtered.length} de {products.length} resultados{mode === 'demo' ? ' de demostración' : ''}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2">
                  <span className="font-semibold text-petrol">Ordenar</span>
                  <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="recommended">Recomendado</option>
                    <option value="price_asc">Menor precio</option>
                    <option value="price_desc">Mayor precio</option>
                    <option value="total_asc">Menor total con despacho (si se conoce)</option>
                  </select>
                </label>
                <button type="button" className="btn-secondary" aria-pressed={grouped} onClick={() => setGrouped((g) => !g)}>
                  <Layers aria-hidden className="h-5 w-5" /> Mismo producto en varias tiendas
                </button>
              </div>
            </div>

            {grouped ? (
              groups.length ? (
                <ul className="space-y-4">
                  {groups.map((g) => (
                    <li key={g.key} className="card p-4">
                      <h3 className="text-lg font-bold">{g.title}</h3>
                      <p className="text-slate-700">
                        En {g.merchantCount} tiendas · {g.minPrice !== null ? `desde ${formatCLP(g.minPrice)}` : 'precios no informados'}
                        {g.maxPrice !== null && g.minPrice !== null && g.maxPrice !== g.minPrice ? ` hasta ${formatCLP(g.maxPrice)} (diferencia de ${formatCLP(g.maxPrice - g.minPrice)})` : ''}
                      </p>
                      <p className="text-sm text-slate-600">
                        Por qué creemos que es el mismo producto: {g.basis.join(', ')}.
                        {g.unverified.length ? ` No todas las tiendas informan: ${g.unverified.join(', ')}. Confírmalo en la ficha antes de comprar.` : ''}
                      </p>
                      <table className="mt-3 w-full text-left">
                        <caption className="sr-only">Ofertas de {g.title}</caption>
                        <thead>
                          <tr className="border-b">
                            <th scope="col" className="py-2">Tienda</th>
                            <th scope="col">Precio</th>
                            <th scope="col">Despacho</th>
                            <th scope="col"><span className="sr-only">Acción</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.offers.map((o) => (
                            <tr key={o.id} className="border-b border-slate-100">
                              <td className="py-2 font-semibold">{o.merchant.name}</td>
                              <td>
                                {formatCLP(o.price)}
                                {o.priceConditions.some((c) => c.requiresStoreCard && c.price !== null) && (
                                  <span className="block text-sm text-slate-600">Precio con condición (suele exigir la tarjeta de la tienda): {formatCLP(o.priceConditions.find((c) => c.requiresStoreCard && c.price !== null)!.price)}</span>
                                )}
                              </td>
                              <td>{o.shippingCost === 0 ? 'Gratis' : o.shippingCost !== null ? formatCLP(o.shippingCost) : 'No informado'}</td>
                              <td className="text-right">
                                <button type="button" className="btn-ghost !min-h-11" onClick={() => openBuy(o)}>
                                  Comprar con ayuda
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="card p-4">No encontramos el mismo modelo en más de una tienda en estos resultados. Solo agrupamos cuando coinciden identificadores verificables (marca y código de modelo, o línea y capacidad) y no hay diferencias de variante como color, tamaño o capacidad.</p>
              )
            ) : filtered.length ? (
              <ol className="grid list-none gap-5 sm:grid-cols-2">
                {filtered.map((r, i) => (
                  <li key={r.product.id}>
                    <ProductCard ranked={r} position={i + 1} showReason={!prefs.simpleLanguage || i < 3} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="card p-4">Ningún resultado cumple estos filtros. Prueba quitando alguno.</p>
            )}
          </section>
        </div>
      )}

      {status === 'done' && products.length === 0 && <p className="card p-4">No encontramos productos para esa búsqueda. Prueba con otras palabras.</p>}
    </div>
  );
}
