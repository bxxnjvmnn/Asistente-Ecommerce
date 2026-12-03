import { BRAND, formatCLP, formatDateTime, type GuideStep } from '@pausa/shared';
import { ArrowLeft, Check, ExternalLink, HelpCircle, MessageCircle, RotateCcw, Send, ShieldAlert, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LogoMark } from '../../components/Logo';
import { useGuide } from '../../store/guide';
import { usePreferences } from '../../store/preferences';
import { respond, initialContext } from '../conversation/engine';
import { MicroLesson } from '../education/MicroLesson';
import type { LESSONS } from '../education/lessons';
import { MessageAnalyzer } from '../fraud-protection/MessageAnalyzer';
import { MicButton } from '../voice/VoiceControls';
import { announce, isSynthesisSupported, speak, stopSpeaking, useVoice } from '../voice/speech';
import { closePipWindow } from './pip';
import { SITUATIONS } from './situations';

const STAGE_LESSONS: Partial<Record<GuideStep['id'], (keyof typeof LESSONS)[]>> = {
  review_product: ['externalSeller'],
  add_to_cart: ['cart'],
  delivery: ['shipping'],
  final_cost: ['finalPrice', 'cardPrice'],
  payment: ['codes', 'officialPayment'],
};

function VerificationBadge({ step, reviewedAt }: { step: GuideStep; reviewedAt: string | null }) {
  if (step.verificationStatus === 'verified_public')
    return <span className="rounded-full bg-ok/10 px-2.5 py-0.5 text-xs font-bold text-ok">✓ Verificado en página pública{reviewedAt ? ` (${reviewedAt})` : ''}</span>;
  if (step.verificationStatus === 'pending_review') return <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-xs font-bold text-warn-ink">Pendiente de revisión</span>;
  return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">Instrucción general</span>;
}

function LabelsToFind({ step }: { step: GuideStep }) {
  if (!step.buttonLabels.length) return null;
  const verified = step.verificationStatus === 'verified_public';
  return (
    <div className="rounded-2xl bg-petrol/5 p-3">
      <p className="text-sm font-semibold text-petrol">{verified ? 'Busca un botón o texto que diga:' : 'Según la tienda, puede llamarse:'}</p>
      <ul className="mt-1 flex flex-wrap gap-2">
        {step.buttonLabels.map((l) => (
          <li key={l} className="rounded-xl border-2 border-petrol/20 bg-white px-3 py-1 font-bold text-ink">
            “{l}”
          </li>
        ))}
      </ul>
      {!verified && <p className="mt-1 text-xs text-slate-600">Son nombres comunes; no los comprobamos en esta tienda.</p>}
    </div>
  );
}

export function GuidePanel({ inPip = false }: { inPip?: boolean }) {
  const g = useGuide();
  const prefs = usePreferences();
  const micBlocked = useVoice((s) => s.micBlocked);
  const speaking = useVoice((s) => s.speaking);
  const caption = useVoice((s) => s.caption);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const step = g.guide?.steps[g.stepIndex] ?? null;
  const total = g.guide?.steps.length ?? 0;

  useEffect(() => {
    setChecked({});
    setAnswer(null);
    if (step && g.active) {
      const text = `Paso ${g.stepIndex + 1} de ${total}. ${step.title}. ${step.instruction}`;
      if (prefs.repeatInstructions) speak(text);
      else announce(text);
    }
    headingRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.stepIndex, g.finished]);

  if (!g.active || !g.guide || !g.product || !step) return null;
  const p = g.product;
  const allChecked = !prefs.confirmations || step.checklist.every((c) => checked[c]);

  function handleQuestion(text: string) {
    const q = text.trim();
    if (!q) return;
    const r = respond(q, { ...initialContext(), guideActive: true, simpleLanguage: prefs.simpleLanguage });
    for (const a of r.actions) {
      if (a.type === 'guide') {
        if (a.op === 'next') g.next();
        if (a.op === 'back') g.back();
        if (a.op === 'help') g.askHelp();
        if (a.op === 'situations') g.setView('situations');
        if (a.op === 'repeat') speak(`${step!.title}. ${step!.instruction}`);
      }
      if (a.type === 'risk') {
        g.setView('safety');
      }
    }
    const reply = r.intent === 'unknown' || r.intent === 'search' ? 'Puedo ayudarte con este paso: dime “ya lo hice”, “no lo encuentro”, “repetir”, “volver” o “me aparece otra cosa”.' : r.reply;
    setAnswer(reply);
    announce(reply);
    setQuestion('');
  }

  function endAssistance() {
    if (prefs.confirmations && !confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    g.end();
    closePipWindow();
  }

  const situation = SITUATIONS.find((s) => s.id === g.situationId) ?? null;

  return (
    <section aria-label={`Guía de compra de ${BRAND.name}`} className={`flex flex-col gap-3 ${inPip ? 'min-h-screen bg-cloud p-3' : ''}`}>
      <header className="flex items-start gap-2">
        <LogoMark className="h-9 w-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-teal-dark">{BRAND.guideName} · {g.guide.retailerName}</p>
          <p className="truncate font-semibold text-ink" title={p.title}>
            {p.title}
          </p>
          <p className="text-sm text-slate-700">
            {p.price !== null ? `${formatCLP(p.price)} (consultado ${formatDateTime(p.fetchedAt)})` : 'Precio no informado por la tienda'}
          </p>
        </div>
      </header>

      {!g.specific && g.stepIndex === 0 && (
        <p className="rounded-2xl bg-slate-100 p-2 text-sm text-slate-700">No tenemos una guía específica de esta tienda: te daré instrucciones generales.</p>
      )}

      {p.productUrl && !g.storeOpened && !g.finished && (
        <a href={p.productUrl} target="_blank" rel="noopener noreferrer" onClick={() => g.markStoreOpened()} className="btn-primary w-full">
          <ExternalLink aria-hidden className="h-5 w-5" /> Abrir {g.guide.retailerName === 'Tienda en línea' ? 'la tienda' : p.merchant.name}
        </a>
      )}

      {prefs.stepByStep && !g.finished && (
        <div>
          <p className="text-sm font-semibold text-petrol">
            Paso {g.stepIndex + 1} de {total}
          </p>
          <div role="progressbar" aria-label="Progreso de la compra" aria-valuemin={1} aria-valuemax={total} aria-valuenow={g.stepIndex + 1} className="mt-1 h-3 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-teal-dark" style={{ width: `${((g.stepIndex + 1) / total) * 100}%` }} />
          </div>
        </div>
      )}

      {(speaking || (caption && isSynthesisSupported())) && (
        <div className="flex items-start gap-2 rounded-2xl bg-petrol p-2 text-sm text-white">
          <Volume2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">
            <span className="sr-only">{BRAND.name} está diciendo: </span>
            {prefs.transcripts && caption ? caption : `${BRAND.name} está leyendo en voz alta.`}
          </p>
          <button type="button" className="tap rounded-xl bg-white/15 px-2 font-semibold hover:bg-white/25" onClick={stopSpeaking}>
            Detener voz
          </button>
        </div>
      )}

      {g.finished ? (
        <div className="card space-y-3 p-4" aria-live="polite">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-ok">
            Terminaste la guía
          </h2>
          <p>PAUSA no puede ver la tienda, así que no sabe si la compra se completó. Revisa que tengas un número de pedido o un correo de confirmación.</p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => g.back()}>
              <ArrowLeft aria-hidden className="h-5 w-5" /> Volver
            </button>
            <button type="button" className="btn-primary flex-1" onClick={() => { g.end(); closePipWindow(); }}>
              <Check aria-hidden className="h-5 w-5" /> Finalizar
            </button>
          </div>
        </div>
      ) : (
        <div className="card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <VerificationBadge step={step} reviewedAt={g.guide.lastReviewedAt} />
            {step.sensitive && <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-bold text-danger">Micrófono apagado</span>}
          </div>
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-petrol">
            {step.title}
          </h2>

          {g.view === 'step' && (
            <>
              <p className="text-lg" aria-live="polite">
                {step.instruction}
              </p>
              <LabelsToFind step={step} />
              {prefs.confirmations && step.checklist.length > 0 && (
                <fieldset className="space-y-1">
                  <legend className="text-sm font-semibold text-petrol">Antes de seguir, confirma:</legend>
                  {step.checklist.map((c) => (
                    <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-1 hover:bg-petrol/5">
                      <input type="checkbox" className="h-6 w-6 accent-teal-dark" checked={Boolean(checked[c])} onChange={(e) => setChecked((s) => ({ ...s, [c]: e.target.checked }))} />
                      <span>{c}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {step.securityTip && (
                <p className="flex items-start gap-2 rounded-2xl bg-warn/10 p-3 text-warn-ink">
                  <ShieldAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
                  {step.securityTip}
                </p>
              )}
              {!prefs.oneStepAtATime && (STAGE_LESSONS[step.id] ?? []).map((l) => <MicroLesson key={l} id={l} />)}
            </>
          )}

          {g.view === 'help' && (
            <div className="space-y-2" aria-live="polite">
              <p className="text-lg">{step.helpInstruction}</p>
              <LabelsToFind step={step} />
              {step.alternativePaths.length > 0 && (
                <ul className="list-disc space-y-1 pl-5">
                  {step.alternativePaths.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
              {g.helpCount >= 2 ? (
                <div className="rounded-2xl bg-petrol/5 p-3">
                  <p className="font-semibold">¿Qué opciones aparecen en tu pantalla?</p>
                  <button type="button" className="btn-secondary mt-2 w-full" onClick={() => g.setView('situations')}>
                    Elegir lo que veo
                  </button>
                  <p className="mt-2 text-sm text-slate-700">Si aun así no puedes avanzar, contacta a la tienda por su canal oficial (chat o teléfono de su página).</p>
                </div>
              ) : (
                <button type="button" className="btn-ghost w-full" onClick={() => g.askHelp()}>
                  Sigo sin encontrarlo
                </button>
              )}
              <button type="button" className="btn-secondary w-full" onClick={() => g.setView('step')}>
                Volver a la instrucción
              </button>
            </div>
          )}

          {g.view === 'situations' && (
            <div className="space-y-2" aria-live="polite">
              {situation ? (
                <>
                  <p className="font-semibold text-petrol">{situation.label}</p>
                  <p className="text-lg">{situation.instruction}</p>
                  {situation.goTo && g.guide.steps.findIndex((s) => s.id === situation.goTo) !== g.stepIndex && (
                    <button
                      type="button"
                      className="btn-primary w-full"
                      onClick={() => {
                        const i = g.guide!.steps.findIndex((s) => s.id === situation.goTo);
                        if (i >= 0) useGuide.setState({ stepIndex: i, view: 'step', situationId: null, helpCount: 0 });
                      }}
                    >
                      Ir a ese paso
                    </button>
                  )}
                  <button type="button" className="btn-secondary w-full" onClick={() => g.chooseSituation(null)}>
                    Elegir otra situación
                  </button>
                </>
              ) : (
                <>
                  <p className="font-semibold">¿Qué te aparece?</p>
                  <ul className="space-y-2">
                    {SITUATIONS.map((s) => (
                      <li key={s.id}>
                        <button type="button" className="chip w-full" onClick={() => { g.chooseSituation(s.id); announce(s.instruction); }}>
                          {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <button type="button" className="btn-ghost w-full" onClick={() => { g.chooseSituation(null); g.setView('step'); }}>
                Volver a la instrucción
              </button>
            </div>
          )}

          {g.view === 'safety' && (
            <div className="space-y-2">
              <p className="font-semibold">¿Te pidieron algo extraño? Pega el mensaje y lo reviso.</p>
              <MessageAnalyzer compact />
              <button type="button" className="btn-ghost w-full" onClick={() => g.setView('step')}>
                Volver a la instrucción
              </button>
            </div>
          )}

          {g.view === 'ask' && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                handleQuestion(question);
              }}
            >
              <label htmlFor="guide-question" className="label">
                Escribe tu pregunta
              </label>
              <div className="flex gap-2">
                <input id="guide-question" className="input" value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} placeholder="Ej.: no encuentro el botón" />
                <button type="submit" className="btn-primary !px-3" aria-label="Enviar pregunta">
                  <Send aria-hidden className="h-5 w-5" />
                </button>
              </div>
              {!step.sensitive && !micBlocked && prefs.voiceSearch && (
                <div className="flex items-center gap-2">
                  <MicButton size="md" onResult={handleQuestion} label="Preguntar por voz" />
                  <span className="text-sm text-slate-600">O pregunta por voz</span>
                </div>
              )}
              {answer && (
                <p role="status" className="rounded-2xl bg-teal-light/15 p-3">
                  {answer}
                </p>
              )}
              <button type="button" className="btn-ghost w-full" onClick={() => g.setView('step')}>
                Volver a la instrucción
              </button>
            </form>
          )}
        </div>
      )}

      {!g.finished && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-primary col-span-2" onClick={() => g.next()} disabled={g.view === 'step' && !allChecked} aria-describedby={!allChecked ? 'guide-check-hint' : undefined}>
              <Check aria-hidden className="h-5 w-5" /> Ya lo hice
            </button>
            {!allChecked && g.view === 'step' && (
              <p id="guide-check-hint" className="col-span-2 -mt-1 text-center text-sm text-slate-600">
                Marca las confirmaciones de arriba para seguir.
              </p>
            )}
            <button type="button" className="btn-secondary" onClick={() => g.askHelp()}>
              <HelpCircle aria-hidden className="h-5 w-5" /> No lo encuentro
            </button>
            <button type="button" className="btn-secondary" onClick={() => speak(`${step.title}. ${step.instruction}`)}>
              <RotateCcw aria-hidden className="h-5 w-5" /> Repetir
            </button>
            <button type="button" className="btn-secondary" onClick={() => g.back()} disabled={g.stepIndex === 0}>
              <ArrowLeft aria-hidden className="h-5 w-5" /> Volver
            </button>
            <button type="button" className="btn-secondary" onClick={() => g.setView('situations')}>
              Me aparece otra cosa
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => g.setView('ask')}>
              <MessageCircle aria-hidden className="h-5 w-5" /> Preguntar
            </button>
            <button type="button" className="btn-ghost text-danger" onClick={() => g.setView('safety')}>
              <ShieldAlert aria-hidden className="h-5 w-5" /> Seguridad
            </button>
          </div>
        </>
      )}

      <div className="border-t border-slate-200 pt-2">
        {confirmEnd ? (
          <div className="flex items-center gap-2" role="alertdialog" aria-label="Confirmar fin de la asistencia">
            <p className="flex-1 text-sm font-semibold">¿Terminar la asistencia?</p>
            <button type="button" className="btn-danger !px-3" onClick={endAssistance}>
              Sí, terminar
            </button>
            <button type="button" className="btn-secondary !px-3" onClick={() => setConfirmEnd(false)}>
              No
            </button>
          </div>
        ) : (
          <button type="button" className="btn-ghost w-full text-slate-700" onClick={endAssistance}>
            <X aria-hidden className="h-5 w-5" /> Finalizar asistencia
          </button>
        )}
        <p className="mt-1 text-center text-xs text-slate-600">PAUSA te acompaña, pero no puede ver ni controlar la página de la tienda.</p>
      </div>
    </section>
  );
}
