import { checkDestination, formatCLP, type PriceCheckResponse } from '@pausa/shared';
import { AlertTriangle, BadgeCheck, ExternalLink, Info, LayoutList, Loader2, PictureInPicture2, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { ApiRequestError, getGuide, verifyPrice } from '../../services/api';
import { VerificationChecks } from '../verification/VerificationBadge';
import { useSearch } from '../../store/search';
import { useGuide } from '../../store/guide';
import { useUi } from '../../store/ui';
import { announce } from '../voice/speech';
import { isPipSupported, openPipWindow, usePip } from './pip';

/**
 * "Comprar con ayuda de PAUSA": dos acciones explícitas para no depender de abrir
 * varias ventanas en un solo clic (los navegadores pueden bloquearlo):
 *   1. Activar mi asistente (ventana flotante o guía dentro de PAUSA)
 *   2. Abrir tienda (pestaña nueva; PAUSA queda abierta)
 */
export function BuyDialog() {
  const { buy: product, close } = useUi();
  const guide = useGuide();
  const pipWin = usePip((s) => s.win);
  const pipError = usePip((s) => s.error);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const navigate = useNavigate();
  const supported = isPipSupported();

  // Revisión del destino (dominio oficial del comercio) antes de ofrecer abrir la tienda.
  const destination = useMemo(() => (product ? checkDestination(product) : null), [product]);
  const [confirmedWarn, setConfirmedWarn] = useState(false);
  useEffect(() => setConfirmedWarn(false), [product?.id]);
  const priceCheck = useSearch((s) => (product ? s.priceChecks[product.id] : undefined));
  const verification = useSearch((s) => (product ? s.verifications[product.id] : undefined));
  const autoChecking = useSearch((s) => (product ? Boolean(s.verifying[product.id]) : false));
  const [checking, setChecking] = useState(false);
  const [checkErr, setCheckErr] = useState<string | null>(null);

  async function confirmPrice() {
    if (!product?.productUrl) return;
    setChecking(true);
    setCheckErr(null);
    try {
      const r: PriceCheckResponse = await verifyPrice(product.productUrl, product.price);
      useSearch.getState().applyPriceCheck(product.id, r);
      announce(r.message);
    } catch (e) {
      setCheckErr(e instanceof ApiRequestError ? e.message : 'No pudimos confirmar el precio. Revísalo en la tienda antes de pagar.');
    } finally {
      setChecking(false);
    }
  }
  const assistantReady = guide.active && guide.product?.id === product?.id;

  async function activate(mode: 'pip' | 'inline' | 'window') {
    if (!product) return;
    setErr(null);
    // La ventana flotante se pide primero, dentro del gesto del usuario.
    const pipPromise = mode === 'pip' ? openPipWindow() : Promise.resolve(null);
    setLoading(true);
    try {
      const [{ guide: g, specific }] = await Promise.all([getGuide(product.merchant.id), pipPromise]);
      useGuide.getState().start(product, g, specific);
      announce(`Asistente activado para ${product.merchant.name}. ${g.steps[0].title}: ${g.steps[0].instruction}`);
      if (mode === 'window') {
        const w = window.open('/guia-ventana', 'pausa-guia', 'popup,width=400,height=680');
        if (!w) setErr('El navegador bloqueó la ventana. La guía queda disponible dentro de PAUSA.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No pudimos preparar la guía.');
    } finally {
      setLoading(false);
    }
  }

  if (!product) return <Dialog open={false} onClose={close} title="">{null}</Dialog>;

  return (
    <Dialog open={Boolean(product)} onClose={close} title="Comprar con ayuda de PAUSA" description={`${product.title} · ${product.price !== null ? formatCLP(product.price) : 'precio no informado'} · ${product.merchant.name}`}>
      <div className="space-y-5">
        <p className="flex items-start gap-2 rounded-2xl bg-petrol/5 p-3">
          <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-petrol" />
          <span>
            Se abrirá la página de <strong>{product.merchant.name}</strong> en otra pestaña. La compra y el pago los haces tú, en la tienda. PAUSA te acompaña con instrucciones, pero <strong>no puede ver ni controlar</strong> esa página.
          </span>
        </p>

        {destination && (
          <section aria-labelledby="destino-titulo" className={`rounded-2xl border-2 p-3 ${destination.level === 'ok' ? 'border-teal-dark/30' : 'border-warn'}`}>
            <h3 id="destino-titulo" className="flex items-center gap-2 font-bold text-petrol">
              {destination.level === 'ok' ? <ShieldCheck aria-hidden className="h-5 w-5 text-teal-dark" /> : <AlertTriangle aria-hidden className="h-5 w-5 text-warn-ink" />}
              Antes de abrir la tienda
            </h3>
            <ul className="mt-1 space-y-1">
              {destination.findings.map((f) => (
                <li key={f} className={destination.level === 'ok' ? '' : 'text-warn-ink'}>{f}</li>
              ))}
              {destination.domain && destination.level !== 'block' && product.sourceType !== 'demo' && (
                <li>
                  En la barra de direcciones debe aparecer <strong>{destination.domain}</strong>.
                </li>
              )}
            </ul>
            <details className="mt-2">
              <summary className="cursor-pointer font-semibold text-teal-dark">Recomendaciones para comprar seguro</summary>
              <ul className="mt-1 list-inside list-disc space-y-1 text-slate-700">
                {destination.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
            <p className="mt-2 text-sm text-slate-600">Esta revisión no certifica a la tienda ni al vendedor.</p>
          </section>
        )}

        {product.sourceType === 'firecrawl' && product.productUrl && (
          <section aria-labelledby="precio-titulo" className="card p-4">
            <h3 id="precio-titulo" className="font-bold text-petrol">Precio</h3>
            <p className="text-slate-700">
              PAUSA leyó {product.price !== null ? formatCLP(product.price) : 'este producto'} en la lista de la tienda. A veces la ficha del producto tiene otro precio o dice que está agotado.
            </p>
            {priceCheck ? (
              <p role="status" className={`mt-2 flex items-start gap-2 rounded-2xl p-3 ${priceCheck.status === 'match' ? 'bg-ok/10' : 'bg-warn/10 text-warn-ink'}`}>
                {priceCheck.status === 'match' ? <BadgeCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ok" /> : <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />}
                <span>
                  {verification ? verification.detail : priceCheck.message} <span className="text-sm">(revisado el {new Date(priceCheck.checkedAt).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })})</span>
                </span>
              </p>
            ) : (
              <>
                {verification && <p className="mt-2 rounded-2xl bg-slate-100 p-3 text-ink">{verification.detail}</p>}
                <button type="button" className="btn-secondary mt-2 w-full" onClick={() => void confirmPrice()} disabled={checking || autoChecking}>
                  {checking || autoChecking ? <Loader2 aria-hidden className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : <BadgeCheck aria-hidden className="h-5 w-5" />}
                  {checking || autoChecking ? 'Revisando la ficha…' : verification ? 'Intentar confirmar de nuevo' : 'Confirmar precio en la ficha de la tienda'}
                </button>
              </>
            )}
            {verification && priceCheck && (
              <details className="mt-2">
                <summary className="cursor-pointer font-semibold text-teal-dark">Qué revisé en la ficha</summary>
                <VerificationChecks verification={verification} />
                <p className="mt-1 text-sm text-slate-600">"Sin confirmar" significa que la ficha no publica ese dato de forma legible: revísalo en la tienda.</p>
              </details>
            )}
            {checkErr && <p role="alert" className="mt-2 text-warn-ink">{checkErr}</p>}
          </section>
        )}

        <ol className="space-y-4">
          <li className="card p-4">
            <p className="text-lg font-bold text-petrol">1. Activar mi asistente</p>
            {supported ? (
              <>
                <p className="text-slate-700">Se abrirá una ventana pequeña que queda encima de la tienda con las instrucciones paso a paso.</p>
                <button type="button" className="btn-primary mt-3 w-full" onClick={() => void activate('pip')} disabled={loading}>
                  <PictureInPicture2 aria-hidden className="h-5 w-5" /> {assistantReady && pipWin ? 'Asistente activo' : 'Activar mi asistente'}
                </button>
                {pipError && <p role="alert" className="mt-2 text-warn-ink">{pipError}</p>}
              </>
            ) : (
              <>
                <p className="text-slate-700">Tu navegador no permite ventanas flotantes. La guía quedará en esta pestaña de PAUSA: cambia de pestaña para consultarla. También puedes intentar abrirla en una ventana aparte.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button type="button" className="btn-primary" onClick={() => void activate('inline')} disabled={loading}>
                    <LayoutList aria-hidden className="h-5 w-5" /> Activar guía en PAUSA
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => void activate('window')} disabled={loading}>
                    Abrir en ventana aparte
                  </button>
                </div>
              </>
            )}
            {assistantReady && <p className="mt-2 font-semibold text-ok" role="status">✓ Asistente listo</p>}
          </li>
          <li className="card p-4">
            <p className="text-lg font-bold text-petrol">2. Abrir tienda</p>
            <p className="text-slate-700">Mantén abierta esta pestaña de PAUSA. Para volver, toca la pestaña de PAUSA en la parte superior del navegador.</p>
            {destination?.level === 'block' ? (
              <p className="mt-2 font-semibold text-warn-ink">PAUSA no ofrece abrir este enlace. Si quieres comprar este producto, busca la tienda escribiendo tú mismo su dirección.</p>
            ) : destination?.level === 'warn' && !confirmedWarn ? (
              <button type="button" className="btn-secondary mt-3 w-full" onClick={() => setConfirmedWarn(true)}>
                Leí la advertencia y quiero continuar
              </button>
            ) : product.productUrl ? (
              <a
                href={product.productUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${assistantReady ? 'btn-primary' : 'btn-secondary'} mt-3 w-full`}
                onClick={() => guide.markStoreOpened()}
              >
                <ExternalLink aria-hidden className="h-5 w-5" /> Abrir {product.merchant.name}
                <span className="sr-only"> (se abre en una pestaña nueva)</span>
              </a>
            ) : (
              <p className="mt-2 text-warn-ink">La tienda no entregó un enlace válido para este producto.</p>
            )}
          </li>
        </ol>
        {err && <p role="alert" className="rounded-2xl bg-warn/10 p-3 text-warn-ink">{err}</p>}
        {assistantReady && (
          <button type="button" className="btn-ghost w-full" onClick={() => { close(); navigate('/guia'); }}>
            Ver todos los pasos en PAUSA
          </button>
        )}
      </div>
    </Dialog>
  );
}
