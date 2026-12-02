import { categoryLabel, CONFIRM_LABEL, formatCLP, formatDateTime, formatShipping, UNKNOWN_LABEL, type ProductResult } from '@pausa/shared';
import { Save, ShoppingCart, Trash2, TriangleAlert, Volume2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { MAX_COMPARE, useCompare } from '../store/compare';
import { useUi } from '../store/ui';
import { speak } from '../features/voice/speech';

type RowDef = { label: string; get: (p: ProductResult) => string | null };

const ROWS: RowDef[] = [
  { label: 'Precio', get: (p) => (p.price !== null ? formatCLP(p.price) : null) },
  { label: 'Precio con tarjeta de la tienda', get: (p) => { const c = p.priceConditions.find((x) => x.requiresStoreCard && x.price); return c ? `${formatCLP(c.price)} (solo con esa tarjeta)` : null; } },
  { label: 'Tienda', get: (p) => `${p.merchant.name}${p.merchant.isMarketplace ? ' (marketplace)' : ''}` },
  { label: 'Vendedor', get: (p) => (p.seller.name ? `${p.seller.name}${p.seller.type === 'marketplace_seller' ? ' (externo)' : ''}` : null) },
  { label: 'Disponibilidad', get: (p) => (p.availability === 'in_stock' ? 'Disponible' : p.availability === 'out_of_stock' ? 'Sin stock' : null) },
  { label: 'Despacho', get: (p) => (p.shippingCost !== null || p.homeDelivery !== null ? formatShipping(p.shippingCost, p.homeDelivery) : null) },
  { label: 'Entrega estimada', get: (p) => p.deliveryEstimate },
  { label: 'Marca y modelo', get: (p) => [p.brand, p.model].filter(Boolean).join(' ') || null },
  { label: 'Características', get: (p) => (p.features.length ? p.features.slice(0, 6).join(' · ') : null) },
  { label: 'Facilidad de uso (según la tienda)', get: (p) => (p.accessibilityFeatures.length ? p.accessibilityFeatures.join(' · ') : null) },
  { label: 'Consultado', get: (p) => formatDateTime(p.fetchedAt) },
];

export function ComparePage() {
  const { items, remove, clear, saved, save, setItems, deleteSaved } = useCompare();
  const openBuy = useUi((s) => s.openBuy);
  const [name, setName] = useState('');
  const categories = new Set(items.map((p) => p.category ?? 'otros'));
  const mixed = categories.size > 1;
  const hasDemo = items.some((p) => p.sourceType === 'demo');

  function readAloud() {
    const text = items
      .map((p, i) => `Producto ${i + 1}: ${p.title}. ${p.price !== null ? formatCLP(p.price) : 'Precio no informado'}. En ${p.merchant.name}. ${formatShipping(p.shippingCost, p.homeDelivery)}.`)
      .join(' ');
    speak(text);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold text-petrol">Mis comparaciones</h1>
        <p className="text-slate-700">Compara hasta {MAX_COMPARE} productos lado a lado. Los datos que una tienda no informa se indican claramente.</p>
      </header>

      {items.length === 0 ? (
        <div className="card space-y-3 p-6">
          <p className="text-lg">Todavía no agregas productos para comparar.</p>
          <p className="text-slate-700">En los resultados, presiona “Comparar” en hasta tres productos.</p>
          <Link to="/" className="btn-primary">
            Buscar productos
          </Link>
        </div>
      ) : (
        <>
          {mixed && (
            <p role="note" className="flex items-start gap-2 rounded-2xl border-2 border-warn bg-warn/10 p-3 text-warn-ink">
              <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
              Estos productos son de tipos distintos ({Array.from(categories).map(categoryLabel).join(', ')}). Compáralos con cuidado: no son equivalentes.
            </p>
          )}
          {hasDemo && <p className="rounded-2xl bg-warn/10 p-3 font-semibold text-warn-ink">Incluye productos ficticios del modo demostración.</p>}
          <div className="card overflow-x-auto p-2">
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <caption className="sr-only">Comparación de productos</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-48 p-3 text-petrol">
                    <span className="sr-only">Dato</span>
                  </th>
                  {items.map((p) => (
                    <th key={p.id} scope="col" className="p-3 align-top">
                      <p className="font-bold text-ink">{p.title}</p>
                      <button type="button" className="btn-ghost mt-1 !min-h-10 !px-2 text-sm" onClick={() => remove(p.id)} aria-label={`Quitar ${p.title} de la comparación`}>
                        <X aria-hidden className="h-4 w-4" /> Quitar
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label} className="border-t border-slate-100">
                    <th scope="row" className="p-3 font-semibold text-petrol">
                      {row.label}
                    </th>
                    {items.map((p) => {
                      const v = row.get(p);
                      return (
                        <td key={p.id} className={`p-3 align-top ${v ? '' : 'text-warn-ink'}`}>
                          {v ?? (
                            <>
                              {UNKNOWN_LABEL}
                              <span className="block text-sm">{CONFIRM_LABEL}</span>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className="border-t border-slate-100">
                  <th scope="row" className="p-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                  {items.map((p) => (
                    <td key={p.id} className="p-3">
                      <button type="button" className="btn-primary w-full" onClick={() => openBuy(p)} disabled={!p.productUrl}>
                        <ShoppingCart aria-hidden className="h-5 w-5" /> Comprar con ayuda
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={readAloud}>
              <Volume2 aria-hidden className="h-5 w-5" /> Escuchar comparación
            </button>
            <button type="button" className="btn-ghost" onClick={clear}>
              <Trash2 aria-hidden className="h-5 w-5" /> Vaciar comparación
            </button>
          </div>
          <form
            className="card flex flex-wrap items-end gap-2 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              save(name);
              setName('');
            }}
          >
            <label className="flex-1">
              <span className="label">Guardar esta comparación (en este navegador)</span>
              <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Lavadoras para mamá" />
            </label>
            <button type="submit" className="btn-secondary">
              <Save aria-hidden className="h-5 w-5" /> Guardar
            </button>
          </form>
        </>
      )}

      {saved.length > 0 && (
        <section aria-labelledby="guardadas">
          <h2 id="guardadas" className="text-xl font-bold text-petrol">
            Comparaciones guardadas
          </h2>
          <ul className="mt-3 space-y-2">
            {saved.map((s) => (
              <li key={s.id} className="card flex flex-wrap items-center justify-between gap-2 p-4">
                <span>
                  <strong>{s.name}</strong> · {s.products.length} productos · {formatDateTime(s.savedAt)}
                </span>
                <span className="flex gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setItems(s.products)}>
                    Abrir
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => deleteSaved(s.id)} aria-label={`Eliminar ${s.name}`}>
                    <Trash2 aria-hidden className="h-5 w-5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-slate-600">Los precios guardados pueden haber cambiado. Confírmalos en la tienda.</p>
        </section>
      )}
    </div>
  );
}
