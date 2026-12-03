import { BRAND, CATEGORIES, formatCLP } from '@pausa/shared';
import { ArrowRight, BadgeCheck, Loader2, LockKeyhole, Search, Settings2, Square, Store, Telescope } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LogoMark } from '../components/Logo';
import { useAssistant } from '../features/conversation/assistant';
import { CategoryIcon } from '../features/search/CategoryIcon';
import { ProductCard } from '../features/search/ProductCard';
import { RiskResult } from '../features/fraud-protection/RiskResult';
import { useRanked } from '../features/recommendations/useRanked';
import { MicButton, RepeatButton, VoiceStatus } from '../features/voice/VoiceControls';
import { PROFILES, usePreferences } from '../store/preferences';
import { useSearch, type StoreProgress } from '../store/search';
import { StoreProgressList } from '../features/search/StoreProgressList';
import { SourceSwitch } from '../features/search/SourceSwitch';
import { AutoVerifyStatus } from '../features/verification/AutoVerifyStatus';
import { announce } from '../features/voice/speech';

export const EXAMPLES = [
  'Necesito una lavadora económica',
  'Busco un celular con letras grandes',
  'Quiero un refrigerador fácil de usar',
  'Necesito alimentos para mi perro',
  'Busco una silla de ruedas',
  'Quiero comprar un televisor por menos de 250 mil pesos',
];

function ProfilePicker() {
  const { profileChosen, applyProfile, set } = usePreferences();
  if (profileChosen) return null;
  return (
    <section aria-labelledby="perfil-titulo" className="card p-5 sm:p-6">
      <h2 id="perfil-titulo" className="text-xl font-bold text-petrol">
        ¿Cómo prefieres utilizar {BRAND.name}?
      </h2>
      <p className="text-slate-700">Elige una o varias opciones. Puedes cambiarlas cuando quieras.</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {PROFILES.map((p) => (
          <li key={p.id}>
            <button type="button" className="chip h-full w-full flex-col items-start !rounded-2xl !py-3" onClick={() => applyProfile(p.id)}>
              <span className="font-bold">{p.title}</span>
              <span className="text-sm font-normal text-slate-600">{p.description}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to="/accesibilidad" className="btn-ghost">
          <Settings2 aria-hidden className="h-5 w-5" /> Ajustar en detalle
        </Link>
        <button type="button" className="btn-ghost" onClick={() => set({ profileChosen: true })}>
          Así está bien
        </button>
      </div>
    </section>
  );
}

function Conversation() {
  const { messages, quickReplies, send } = useAssistant();
  const navigate = useNavigate();
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length]);
  if (!messages.length) return null;
  return (
    <section aria-label={`Conversación con ${BRAND.name}`} className="card p-4 sm:p-6">
      <div role="log" aria-live="off" className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} gap-2`}>
            {m.role === 'pausa' && <LogoMark className="mt-1 h-8 w-8 shrink-0" />}
            <div className={`max-w-[85%] rounded-3xl px-4 py-3 ${m.role === 'user' ? 'bg-petrol text-white' : 'bg-cloud text-ink'}`}>
              <p>
                <span className="sr-only">{m.role === 'user' ? 'Tú dijiste: ' : `${BRAND.name}: `}</span>
                {m.text}
              </p>
              {m.risk && (
                <div className="mt-3">
                  <RiskResult analysis={m.risk} compact />
                  <Link to="/comprar-seguro" className="btn-ghost mt-2">
                    Aprender a comprar seguro <ArrowRight aria-hidden className="h-5 w-5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {quickReplies.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Respuestas rápidas">
          {quickReplies.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => void send(q, navigate)}>
              {q}
            </button>
          ))}
        </div>
      )}
      <RepeatButton className="mt-2" />
    </section>
  );
}

function progressSummary(progress: StoreProgress[], found: number): string {
  const done = progress.filter((p) => p.state !== 'pending').length;
  if (!progress.length) return '';
  return `Revisé ${done} de ${progress.length} páginas de tiendas. Llevo ${found} ${found === 1 ? 'producto' : 'productos'}.`;
}

function SearchStatusBox() {
  const { status, statusMessage, error, cancel, run, criteria, warnings, incomplete, cached, fetchedAt, progress, products, mode, timings } = useSearch();
  const firstFound = useRef(false);
  // Aviso hablado (solo si la persona activó la lectura en voz alta): primeros resultados.
  useEffect(() => {
    if (status !== 'loading') {
      firstFound.current = false;
      return;
    }
    if (products.length > 0 && !firstFound.current) {
      firstFound.current = true;
      announce(`Ya encontré ${products.length === 1 ? 'una opción' : 'algunas opciones'}. Sigo revisando otras tiendas.`);
    }
  }, [status, products.length]);

  if (status === 'loading')
    return (
      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-teal-dark" />
          <p className="flex-1 font-semibold text-petrol" role="status" aria-live="polite">
            {statusMessage}… {progressSummary(progress, products.length)}
          </p>
          <button type="button" className="btn-ghost" onClick={cancel}>
            <Square aria-hidden className="h-4 w-4" /> Detener búsqueda
          </button>
        </div>
        {products.length > 0 && <p className="mt-2 text-slate-700">Puedes revisar las opciones que ya llegaron. El orden puede cambiar cuando terminen las demás tiendas.</p>}
        <StoreProgressList />
      </div>
    );
  if (status === 'error' && error)
    return (
      <div role="alert" className="card border-2 border-warn p-4">
        <p className="font-semibold text-warn-ink">{error.message}</p>
        <StoreProgressList compact />
        {error.demoAvailable && criteria && (
          <button type="button" className="btn-secondary mt-3" onClick={() => void run({ query: criteria.query, budgetMax: criteria.budgetMax, preferences: criteria.preferences, demo: true })}>
            Probar el modo demostración (productos ficticios)
          </button>
        )}
      </div>
    );
  if (status === 'done')
    return (
      <div className="space-y-2">
        <AutoVerifyStatus />
        {incomplete && <p className="rounded-2xl bg-warn/10 p-3 text-warn-ink">Algunas tiendas no pudieron revisarse. La búsqueda puede estar incompleta.</p>}
        {warnings
          .filter((w) => w.code !== 'demo_mode' && w.code !== 'incomplete')
          .map((w) => (
            <p key={w.code} className="rounded-2xl bg-warn/10 p-3 text-warn-ink">
              {w.message}
            </p>
          ))}
        {mode === 'firecrawl' && progress.length > 0 && (
          <details className="card p-3">
            <summary className="cursor-pointer font-semibold text-petrol">Tiendas revisadas en esta búsqueda ({progress.filter((p) => p.state === 'ok').length} de {progress.length} con resultados)</summary>
            <StoreProgressList compact />
            <p className="mt-2 text-sm text-slate-600">Los precios se leen de las listas de cada tienda. Antes de comprar, PAUSA te ofrece confirmarlos en la ficha del producto.</p>
          </details>
        )}
        {fetchedAt && (
          <p className="text-sm text-slate-600">
            Resultados consultados el {new Date(fetchedAt).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' }).replace(/\.$/, '')}
            {cached ? ' (guardados hace poco: no se volvió a consultar a las tiendas)' : ''}. Precios y disponibilidad pueden cambiar.
            {timings && timings.firstProductMs !== null && ` Primer resultado en ${Math.round(timings.firstProductMs / 1000)} s; búsqueda completa en ${Math.round(timings.totalMs / 1000)} s.`}
          </p>
        )}
      </div>
    );
  return null;
}

function AssistedResults() {
  const ranked = useRanked();
  const { status, visibleCount, showMore, criteria, setBudget } = useSearch();
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  if (status !== 'done' && !(status === 'loading' && ranked.length)) return null;
  if (!ranked.length) return null;
  const visible = ranked.slice(0, visibleCount);

  return (
    <section aria-labelledby="resultados-titulo" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="resultados-titulo" className="text-2xl font-bold text-petrol">
            Alternativas recomendadas
          </h2>
          <p className="text-slate-700">
            {criteria?.budgetMax ? `Presupuesto: hasta ${formatCLP(criteria.budgetMax)}. ` : 'Sin presupuesto máximo. '}
            <button type="button" className="font-semibold text-teal-dark underline" onClick={() => setEditingBudget((v) => !v)} aria-expanded={editingBudget}>
              Cambiar presupuesto
            </button>
          </p>
          {editingBudget && (
            <form
              className="mt-2 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(budgetInput.replace(/[^\d]/g, ''));
                setBudget(n > 0 ? n : null);
                setEditingBudget(false);
              }}
            >
              <label className="flex flex-col">
                <span className="label">Máximo en pesos</span>
                <input className="input w-48" inputMode="numeric" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} placeholder="300000" />
              </label>
              <button className="btn-primary" type="submit">
                Aplicar
              </button>
              <p className="w-full text-sm text-slate-600">Se reordenan los resultados actuales, sin una búsqueda nueva.</p>
            </form>
          )}
        </div>
        <Link to="/explorar" className="btn-secondary">
          <Telescope aria-hidden className="h-5 w-5" /> Ver todos ({ranked.length}) con filtros
        </Link>
      </div>
      <ol className="grid list-none gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((r, i) => (
          <li key={r.product.id}>
            <ProductCard ranked={r} position={i + 1} />
          </li>
        ))}
      </ol>
      {ranked.length > visibleCount && (
        <button type="button" className="btn-secondary w-full" onClick={() => showMore(3)}>
          Mostrar más alternativas ({ranked.length - visibleCount} más)
        </button>
      )}
    </section>
  );
}

export function HomePage() {
  const [text, setText] = useState('');
  const { send, messages } = useAssistant();
  const status = useSearch((s) => s.status);
  const prefs = usePreferences();
  const navigate = useNavigate();
  const started = messages.length > 0 || status !== 'idle';

  function submit(value: string) {
    const v = value.trim();
    if (!v) return;
    setText('');
    void send(v, navigate);
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="hero-titulo" className={`${started ? '' : 'pt-2 sm:pt-8'} space-y-5 text-center`}>
        {!started && (
          <>
            <p className="inline-flex items-center gap-2 rounded-full bg-teal-light/25 px-3 py-1 text-sm font-semibold text-petrol">Modo asistido · una pregunta a la vez</p>
            <h1 id="hero-titulo" className="text-4xl font-extrabold tracking-tight text-petrol sm:text-6xl">
              ¿Qué necesitas comprar hoy?
            </h1>
            <p className="mx-auto max-w-2xl text-lg text-slate-700 sm:text-xl">Cuéntame con tus palabras. Busco en varias tiendas, reviso los precios en la ficha de cada una y te muestro hasta tres opciones, explicadas con calma.</p>
          </>
        )}
        {started && (
          <h1 id="hero-titulo" className="sr-only">
            Búsqueda asistida
          </h1>
        )}
        <form
          role="search"
          aria-label="Buscar productos"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="mx-auto flex max-w-3xl items-center gap-2 rounded-[2rem] border-2 border-petrol/15 bg-white p-2 shadow-lg focus-within:border-teal-dark sm:gap-3 sm:p-3"
        >
          <label htmlFor="pausa-search" className="sr-only">
            Escribe lo que necesitas
          </label>
          <input
            id="pausa-search"
            className="tap min-w-0 flex-1 rounded-2xl bg-transparent px-3 text-lg outline-none placeholder:text-slate-500 sm:text-xl"
            placeholder={started ? 'Escribe o pregunta algo…' : 'Ej.: una lavadora fácil de usar hasta 300 mil'}
            value={text}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
          {prefs.voiceSearch && <MicButton onResult={submit} label="Buscar por voz" />}
          <button type="submit" className="btn-primary !rounded-full !px-5 sm:!px-7" aria-label="Buscar">
            <Search aria-hidden className="h-6 w-6" />
            <span className="hidden sm:inline">Buscar</span>
          </button>
        </form>
        <div className="mx-auto max-w-3xl text-left">
          <VoiceStatus showTranscript={prefs.transcripts} />
        </div>
        <SourceSwitch />
        {!started && prefs.voiceSearch && (
          <p className="mx-auto max-w-2xl text-sm text-slate-600">
            El micrófono se activa solo cuando lo presionas, después de explicarte cómo funciona. También puedes escribir: todo funciona igual.
          </p>
        )}
      </section>

      {!started && (
        <ul aria-label={`Cómo te ayuda ${BRAND.name}`} className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-3">
          {[
            { icon: Store, title: 'Varias tiendas, una conversación', text: 'Comparo comercios chilenos y te digo qué dato falta.' },
            { icon: BadgeCheck, title: 'Precios revisados en la ficha', text: 'Antes de recomendar, confirmo precio y stock cuando la tienda lo publica.' },
            { icon: LockKeyhole, title: 'Sin cuentas ni datos bancarios', text: 'Nunca te pido claves, tarjetas ni códigos. Compras en la tienda original.' },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="card flex items-start gap-3 p-4">
              <span className="rounded-2xl bg-teal-light/25 p-2.5 text-teal-dark">
                <Icon aria-hidden className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-bold text-ink">{title}</span>
                <span className="block text-slate-700">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {!started && (
        <>
          <section aria-labelledby="ejemplos-titulo">
            <h2 id="ejemplos-titulo" className="text-center text-lg font-bold text-petrol">
              Puedes pedir, por ejemplo:
            </h2>
            <ul className="mt-3 flex flex-wrap justify-center gap-2">
              {(prefs.fewerOptions ? EXAMPLES.slice(0, 3) : EXAMPLES).map((ex) => (
                <li key={ex}>
                  <button type="button" className="chip" onClick={() => submit(ex)}>
                    “{ex}”
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="categorias-titulo">
            <h2 id="categorias-titulo" className="text-xl font-bold text-petrol">
              Categorías
            </h2>
            <p className="text-slate-700">Accesos rápidos. También puedes buscar cualquier otro producto.</p>
            <ul className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {CATEGORIES.filter((c) => c.sampleQuery).map((c) => (
                <li key={c.id}>
                  <button type="button" className="card tap flex w-full items-center gap-3 p-4 text-left font-semibold text-petrol hover:border-teal-dark" onClick={() => submit(c.sampleQuery)}>
                    <CategoryIcon id={c.id} />
                    {c.label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="card tap flex w-full items-center gap-3 p-4 text-left font-semibold text-petrol hover:border-teal-dark" onClick={() => document.getElementById('pausa-search')?.focus()}>
                  <CategoryIcon id="otros" />
                  Otros productos
                </button>
              </li>
            </ul>
          </section>

          <ProfilePicker />
          {prefs.profileChosen && (
            <p className="text-center">
              <Link to="/accesibilidad" className="btn-ghost">
                <Settings2 aria-hidden className="h-5 w-5" /> Preferencias de accesibilidad
              </Link>
            </p>
          )}
        </>
      )}

      <Conversation />
      <SearchStatusBox />
      <AssistedResults />
    </div>
  );
}
