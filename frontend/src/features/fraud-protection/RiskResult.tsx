import type { RiskAnalysis, RiskLevel } from '@pausa/shared';
import { AlertOctagon, AlertTriangle, Info, ShieldCheck, Volume2 } from 'lucide-react';
import { speak } from '../voice/speech';

const STYLE: Record<RiskLevel, { box: string; icon: typeof Info; title: string }> = {
  none_detected: { box: 'border-ok bg-ok/5', icon: Info, title: 'text-ok' },
  caution: { box: 'border-warn bg-warn/10', icon: AlertTriangle, title: 'text-warn-ink' },
  relevant_risk: { box: 'border-danger bg-danger/5', icon: AlertTriangle, title: 'text-danger' },
  dangerous: { box: 'border-danger bg-danger/10', icon: AlertOctagon, title: 'text-danger' },
};

/**
 * Resultado de PAUSA Protect. El nivel se comunica con ícono + texto (no solo color).
 * Nunca muestra porcentajes ni sellos de "seguro".
 */
export function RiskResult({ analysis, compact = false }: { analysis: RiskAnalysis; compact?: boolean }) {
  const s = STYLE[analysis.level];
  const Icon = s.icon;
  return (
    <section aria-label="Resultado del análisis de seguridad" className={`rounded-3xl border-2 p-5 ${s.box}`}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden className={`mt-0.5 h-8 w-8 shrink-0 ${s.title}`} />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold uppercase tracking-wide ${s.title}`}>{analysis.levelLabel}</p>
          <p className="mt-1 text-lg font-semibold text-ink">{analysis.summary}</p>
        </div>
      </div>
      {analysis.signals.length > 0 && (
        <div className="mt-4">
          <h3 className="font-bold text-petrol">Señales encontradas</h3>
          <ul className="mt-2 space-y-2">
            {analysis.signals.slice(0, compact ? 3 : 10).map((sig, i) => (
              <li key={`${sig.id}-${i}`} className="rounded-2xl bg-white/80 p-3">
                <p className="font-semibold">
                  {sig.label}{' '}
                  <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {sig.evidence === 'observed' ? 'Observado en lo que nos mostraste' : 'No verificado'}
                  </span>
                </p>
                {!compact && <p className="text-slate-700">{sig.explanation}</p>}
                {sig.matchedText && !compact && <p className="mt-1 break-all text-sm text-slate-600">Texto detectado: “{sig.matchedText}”</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 flex items-start gap-2 rounded-2xl bg-white p-3">
        <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-teal-dark" />
        <p>
          <strong>Recomendación: </strong>
          {analysis.recommendation}
        </p>
      </div>
      {!compact && (
        <>
          <p className="mt-3 text-sm text-slate-600">{analysis.context}</p>
          <p className="mt-1 text-sm text-slate-600">{analysis.uncertainty}</p>
        </>
      )}
      <button type="button" className="btn-ghost mt-2 !px-3" onClick={() => speak(`${analysis.levelLabel}. ${analysis.summary} ${analysis.recommendation}`)}>
        <Volume2 aria-hidden className="h-5 w-5" /> Escuchar
      </button>
    </section>
  );
}
