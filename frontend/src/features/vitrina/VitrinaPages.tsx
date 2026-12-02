import { formatCLP, formatShipping, type ProductResult } from '@pausa/shared';
import { ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { ProductImage } from '../../components/ProductImage';
import { useApplyPreferences } from '../../hooks/useApplyPreferences';
import { getDemoProduct } from '../../services/api';
import { useVitrinaCart } from './cart';

/**
 * VITRINA+ — tienda de PRÁCTICA incluida en PAUSA para demostrar la guía sin comercios reales.
 * No vende, no cobra y no pide datos personales ni de pago.
 * Sus etiquetas ("Agregar al carro", "Ver carro", …) son las que usa la guía "vitrina".
 */
export function VitrinaLayout() {
  useApplyPreferences();
  const count = useVitrinaCart((s) => s.items.reduce((n, i) => n + i.qty, 0));
  return (
    <div className="min-h-screen bg-white">
      <p role="note" className="bg-warn px-4 py-2 text-center font-bold text-ink">
        Tienda de práctica de PAUSA. No es una tienda real: no vende productos ni cobra dinero.
      </p>
      <header className="border-b-4 border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <span className="text-2xl font-black tracking-tight">
            VITRINA<span className="text-teal-light">+</span>
          </span>
          <Link to="/vitrina/carro" className="tap inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 font-semibold hover:bg-white/20">
            <ShoppingCart aria-hidden className="h-5 w-5" /> Ver carro ({count})
          </Link>
        </div>
      </header>
      <main id="contenido" className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

export function VitrinaProductPage() {
  const { id = '' } = useParams();
  const [product, setProduct] = useState<ProductResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const add = useVitrinaCart((s) => s.add);

  useEffect(() => {
    getDemoProduct(id).then(setProduct).catch(() => setError('Producto no encontrado en la tienda de práctica.'));
  }, [id]);

  if (error) return <p className="text-lg">{error}</p>;
  if (!product) return <p role="status">Cargando…</p>;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <ProductImage src={null} alt={product.title} category={product.category} className="h-72" />
      <div className="space-y-4">
        <p className="text-sm font-semibold uppercase text-slate-600">{product.brand}</p>
        <h1 className="text-3xl font-bold">{product.title}</h1>
        <p className="text-4xl font-black">{product.price !== null ? formatCLP(product.price) : 'Precio a consultar'}</p>
        {product.originalPrice && <p className="text-slate-600">Precio normal: <s>{formatCLP(product.originalPrice)}</s></p>}
        <p>
          Vendido por <strong>{product.seller.name ?? product.merchant.name}</strong>
        </p>
        <p>{formatShipping(product.shippingCost, product.homeDelivery)}</p>
        <button
          type="button"
          className="tap w-full rounded-xl bg-green-700 px-6 py-3 text-lg font-bold text-white hover:bg-green-800 disabled:opacity-50"
          disabled={product.price === null}
          onClick={() => {
            add(product);
            setAdded(true);
          }}
        >
          Agregar al carro
        </button>
        {added && (
          <p role="status" className="rounded-xl bg-green-50 p-3 font-semibold text-green-800">
            Producto agregado al carro. <Link to="/vitrina/carro" className="underline">Ver carro</Link>
          </p>
        )}
        <h2 className="pt-4 text-xl font-bold">Características</h2>
        <ul className="list-inside list-disc">
          {product.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

type Stage = 'cart' | 'delivery' | 'summary' | 'payment' | 'done';

export function VitrinaCartPage() {
  const { items, setQty, remove, clear } = useVitrinaCart();
  const [stage, setStage] = useState<Stage>('cart');
  const [delivery, setDelivery] = useState<'home' | 'pickup'>('home');
  const [order, setOrder] = useState<string | null>(null);

  const subtotal = items.reduce((n, i) => n + (i.product.price ?? 0) * i.qty, 0);
  const shipping = delivery === 'pickup' ? 0 : Math.max(0, ...items.map((i) => i.product.shippingCost ?? 5990));
  const total = subtotal + shipping;

  if (stage === 'done' && order)
    return (
      <div className="space-y-3">
        <h1 className="text-3xl font-bold text-green-800">Compra de práctica exitosa</h1>
        <p className="text-xl">
          Número de pedido: <strong>{order}</strong>
        </p>
        <p>Recuerda: esta es una tienda de práctica. No se compró nada ni se cobró dinero.</p>
      </div>
    );

  if (!items.length) return <p className="text-lg">Tu carro está vacío.</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{stage === 'cart' ? 'Tu carro' : stage === 'delivery' ? 'Entrega' : stage === 'summary' ? 'Resumen de compra' : 'Pago'}</h1>

      {stage === 'cart' && (
        <>
          <ul className="space-y-3">
            {items.map((i) => (
              <li key={i.product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
                <span className="font-semibold">{i.product.title}</span>
                <span className="flex items-center gap-2">
                  <button type="button" className="tap rounded-lg border px-3" aria-label="Quitar una unidad" onClick={() => setQty(i.product.id, i.qty - 1)}>
                    −
                  </button>
                  <span aria-label="Cantidad">{i.qty}</span>
                  <button type="button" className="tap rounded-lg border px-3" aria-label="Agregar una unidad" onClick={() => setQty(i.product.id, i.qty + 1)}>
                    +
                  </button>
                  <span className="w-28 text-right">{formatCLP((i.product.price ?? 0) * i.qty)}</span>
                  <button type="button" className="tap rounded-lg px-3 text-red-700 underline" onClick={() => remove(i.product.id)}>
                    Eliminar
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="font-semibold">¿Tienes cuenta? En la tienda de práctica no hace falta.</p>
            <button type="button" className="tap mt-2 rounded-xl bg-slate-900 px-6 font-bold text-white" onClick={() => setStage('delivery')}>
              Continuar como invitado
            </button>
          </div>
        </>
      )}

      {stage === 'delivery' && (
        <fieldset className="space-y-3">
          <legend className="font-semibold">¿Cómo quieres recibirlo?</legend>
          <label className="flex min-h-12 items-center gap-3 rounded-xl border p-3">
            <input type="radio" name="delivery" checked={delivery === 'home'} onChange={() => setDelivery('home')} className="h-5 w-5" /> Despacho a domicilio
          </label>
          <label className="flex min-h-12 items-center gap-3 rounded-xl border p-3">
            <input type="radio" name="delivery" checked={delivery === 'pickup'} onChange={() => setDelivery('pickup')} className="h-5 w-5" /> Retiro en tienda
          </label>
          <p className="text-slate-600">{delivery === 'home' ? 'Dirección de práctica: Calle Ejemplo 123, Comuna Demo. No escribas tu dirección real.' : 'Retiro en Tienda Demo Centro, desde 3 días hábiles.'}</p>
          <button type="button" className="tap rounded-xl bg-slate-900 px-6 font-bold text-white" onClick={() => setStage('summary')}>
            Continuar
          </button>
        </fieldset>
      )}

      {stage === 'summary' && (
        <div className="space-y-3">
          <dl className="max-w-md space-y-1 rounded-xl border p-4">
            <div className="flex justify-between"><dt>Productos</dt><dd>{formatCLP(subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Despacho</dt><dd>{shipping === 0 ? 'Gratis' : formatCLP(shipping)}</dd></div>
            <div className="flex justify-between border-t pt-2 text-xl font-bold"><dt>Total</dt><dd>{formatCLP(total)}</dd></div>
          </dl>
          <button type="button" className="tap rounded-xl bg-green-700 px-6 font-bold text-white" onClick={() => setStage('payment')}>
            Ir a pagar
          </button>
        </div>
      )}

      {stage === 'payment' && (
        <div className="space-y-3">
          <p className="rounded-xl bg-yellow-50 p-4">Pago simulado. Esta tienda de práctica no tiene campos de tarjeta: nunca ingreses datos reales en una página de práctica.</p>
          <p className="text-xl font-bold">Total a pagar: {formatCLP(total)}</p>
          <button
            type="button"
            className="tap rounded-xl bg-green-700 px-6 font-bold text-white"
            onClick={() => {
              setOrder(`VP-${Math.floor(100000 + Math.random() * 900000)}`);
              clear();
              setStage('done');
            }}
          >
            Pagar (simulado)
          </button>
        </div>
      )}
    </div>
  );
}
