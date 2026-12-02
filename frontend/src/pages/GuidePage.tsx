import { formatDateTime } from '@pausa/shared';
import { CircleCheck, Circle, PictureInPicture2 } from 'lucide-react';
import { Link } from 'react-router';
import { GuidePanel } from '../features/floating-guide/GuidePanel';
import { isPipSupported, openPipWindow, usePip } from '../features/floating-guide/pip';
import { useGuide } from '../store/guide';

/** Guía dentro de PAUSA: alternativa accesible cuando no hay ventana flotante. */
export function GuidePage() {
  const g = useGuide();
  const pipWin = usePip((s) => s.win);
  if (!g.active || !g.guide) {
    return (
      <div className="card space-y-3 p-6">
        <h1 className="text-2xl font-bold text-petrol">Guía de compra</h1>
        <p>No hay una guía activa. Elige un producto y presiona “Comprar con ayuda de PAUSA”.</p>
        <Link to="/" className="btn-primary">
          Buscar productos
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
      <section aria-labelledby="pasos" className="space-y-4">
        <h1 id="pasos" className="text-3xl font-extrabold text-petrol">
          Guía para comprar en {g.guide.retailerName}
        </h1>
        <p className="text-slate-700">
          Cambia entre la pestaña de la tienda y esta pestaña de PAUSA cuando lo necesites. Tu avance se conserva.
          {g.guide.lastReviewedAt && ` Guía revisada el ${g.guide.lastReviewedAt}.`}
        </p>
        {isPipSupported() && !pipWin && (
          <button type="button" className="btn-secondary" onClick={() => void openPipWindow()}>
            <PictureInPicture2 aria-hidden className="h-5 w-5" /> Abrir en ventana flotante
          </button>
        )}
        <ol className="space-y-2">
          {g.guide.steps.map((s, i) => {
            const done = i < g.stepIndex || g.finished;
            const current = i === g.stepIndex && !g.finished;
            return (
              <li key={s.id} aria-current={current ? 'step' : undefined} className={`card flex items-start gap-3 p-4 ${current ? 'border-2 border-teal-dark' : ''}`}>
                {done ? <CircleCheck aria-hidden className="mt-1 h-6 w-6 shrink-0 text-ok" /> : <Circle aria-hidden className="mt-1 h-6 w-6 shrink-0 text-slate-400" />}
                <div>
                  <p className="font-bold">
                    Paso {i + 1}: {s.title}
                    <span className="sr-only">{done ? ' (completado)' : current ? ' (paso actual)' : ''}</span>
                  </p>
                  <p className="text-slate-700">{s.instruction}</p>
                  <button type="button" className="mt-1 text-sm font-semibold text-teal-dark underline" onClick={() => useGuide.setState({ stepIndex: i, finished: false, view: 'step' })}>
                    Ir a este paso
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <section className="card p-4 text-sm text-slate-700">
          <h2 className="font-bold text-petrol">Sobre esta guía</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {g.guide.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
            {g.guide.reviewedLayout && <li>Diseño revisado: {g.guide.reviewedLayout}</li>}
            {g.product && <li>Precio consultado en PAUSA el {formatDateTime(g.product.fetchedAt)}.</li>}
          </ul>
        </section>
      </section>
      <div className="lg:sticky lg:top-4 lg:self-start">{!pipWin ? <GuidePanel /> : <p className="card p-4">La guía está abierta en la ventana flotante.</p>}</div>
    </div>
  );
}

/** Ventana convencional (popup) para navegadores sin Picture-in-Picture. */
export function GuideWindowPage() {
  const active = useGuide((s) => s.active);
  return <div className="mx-auto max-w-md p-3">{active ? <GuidePanel /> : <p className="card p-4">La guía terminó. Puedes cerrar esta ventana.</p>}</div>;
}
