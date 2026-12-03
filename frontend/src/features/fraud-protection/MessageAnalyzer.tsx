import type { RiskAnalysis } from '@pausa/shared';
import { Lock, Search } from 'lucide-react';
import { useId, useState } from 'react';
import { analyzeMessage } from '../../services/api';
import { announce } from '../voice/speech';
import { useAnnouncer } from '../../store/announcer';
import { usePreferences } from '../../store/preferences';
import { RiskResult } from './RiskResult';

export const EXAMPLE_MESSAGES = [
  'Si me transfieres directamente, puedo venderte el producto más barato.',
  'Hola, soy de la tienda. Para liberar tu pedido envíame el código que te llegó por SMS.',
  '¡Ganaste un premio! Solo por hoy, paga el envío aquí: https://falabella-premios.xyz',
];

/** "¿Te parece sospechoso?" — analiza un mensaje o enlace con reglas. No guarda el mensaje. */
export function MessageAnalyzer({ compact = false, initialText = '' }: { compact?: boolean; initialText?: string }) {
  const [text, setText] = useState(initialText);
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<RiskAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const textId = useId();
  const urlId = useId();
  const warnId = useId();
  const { say, raise } = useAnnouncer();
  const visualAlerts = usePreferences((s) => s.visualAlerts);

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!text.trim() && !url.trim()) {
      setError('Pega un mensaje o un enlace para revisarlo.');
      return;
    }
    setBusy(true);
    try {
      const r = await analyzeMessage({ text: text.trim() || undefined, url: url.trim() || undefined });
      setResult(r);
      say(`${r.levelLabel}. ${r.summary}`);
      announce(`${r.levelLabel}. ${r.summary} ${r.recommendation}`);
      if (visualAlerts && r.level !== 'none_detected') raise(`${r.levelLabel}: ${r.summary}`, r.level === 'caution' ? 'warning' : 'danger');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos analizar el mensaje.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p id={warnId} className="flex items-start gap-2 rounded-2xl bg-petrol/5 p-3 text-petrol">
        <Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
        <span>
          <strong>No escribas contraseñas, claves ni códigos aquí.</strong> No guardamos el mensaje: se revisa y se descarta.
        </span>
      </p>
      <form onSubmit={run} className="space-y-3" aria-describedby={warnId}>
        <div>
          <label htmlFor={textId} className="label">
            Mensaje recibido
          </label>
          <textarea id={textId} className="input min-h-28" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Pega aquí el mensaje que te enviaron" />
        </div>
        {!compact && (
          <div>
            <label htmlFor={urlId} className="label">
              Enlace (opcional)
            </label>
            <input id={urlId} className="input" inputMode="url" maxLength={2048} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            <p className="mt-1 text-sm text-slate-600">PAUSA no abre el enlace: solo revisa cómo está escrito.</p>
          </div>
        )}
        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy}>
          <Search aria-hidden className="h-5 w-5" /> {busy ? 'Revisando…' : 'Revisar mensaje'}
        </button>
      </form>
      {!compact && (
        <div>
          <p className="font-semibold text-petrol">Prueba con un ejemplo:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLE_MESSAGES.map((m) => (
              <button key={m} type="button" className="chip text-sm" onClick={() => { setText(m); setUrl(''); setResult(null); }}>
                {m.length > 48 ? `${m.slice(0, 48)}…` : m}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p role="alert" className="rounded-2xl border-2 border-warn bg-warn/10 p-3 text-warn-ink">{error}</p>}
      {result && <RiskResult analysis={result} compact={compact} />}
    </div>
  );
}
