import { analyzeRisk, formatCLP } from '@pausa/shared';
import { ExternalLink, Info, LayoutList, PictureInPicture2, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { getGuide } from '../../services/api';
import { useGuide } from '../../store/guide';
import { useUi } from '../../store/ui';
import { RiskResult } from '../fraud-protection/RiskResult';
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

  const risk = useMemo(() => (product?.productUrl && product.sourceType !== 'demo' ? analyzeRisk({ url: product.productUrl }) : null), [product]);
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

        {risk && risk.level !== 'none_detected' && <RiskResult analysis={risk} compact />}
        {risk && risk.level === 'none_detected' && (
          <p className="flex items-start gap-2 text-slate-700">
            <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-teal-dark" />
            No vimos señales de riesgo en el enlace. Esto no certifica a la tienda ni al vendedor.
          </p>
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
            {product.productUrl ? (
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
