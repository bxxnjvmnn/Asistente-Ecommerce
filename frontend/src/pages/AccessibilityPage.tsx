import { BRAND } from '@pausa/shared';
import { Ear, Eye, Footprints, Keyboard, Lightbulb, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { pickSpanishVoice, speak } from '../features/voice/speech';
import { SHORTCUTS } from '../hooks/useShortcuts';
import { clearStoredData, PROFILES, usePreferences, type Preferences } from '../store/preferences';

type BoolKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];

function Toggle({ k, label, hint }: { k: BoolKey; label: string; hint?: string }) {
  const value = usePreferences((s) => s[k]);
  const set = usePreferences((s) => s.set);
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-0">
      <div>
        <label htmlFor={id} className="font-semibold text-ink">
          {label}
        </label>
        {hint && (
          <p id={`${id}-h`} className="text-sm text-slate-600">
            {hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={value}
        aria-describedby={hint ? `${id}-h` : undefined}
        onClick={() => set({ [k]: !value } as Partial<Preferences>)}
        className={`tap relative inline-flex w-20 shrink-0 items-center rounded-full border-2 px-1 font-bold transition-colors ${value ? 'border-teal-dark bg-teal-dark text-white' : 'border-slate-400 bg-white text-slate-700'}`}
      >
        <span className={`absolute h-8 w-8 rounded-full shadow transition-all ${value ? 'right-1 bg-white' : 'left-1 bg-slate-400'}`} aria-hidden />
        <span className={`w-full text-sm ${value ? 'pr-9 text-left pl-1' : 'pl-9 text-right pr-1'}`}>{value ? 'Sí' : 'No'}</span>
      </button>
    </div>
  );
}

function Group({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-2 flex items-center gap-2 text-xl font-bold text-petrol">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function AccessibilityPage() {
  const prefs = usePreferences();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es')));
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);
  const activeVoice = pickSpanishVoice(voices, prefs.voiceURI);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold text-petrol">Accesibilidad</h1>
        <p className="max-w-3xl text-lg text-slate-700">¿Cómo prefieres utilizar {BRAND.name}? Elige lo que te acomode. No necesitas contarnos ninguna condición de salud. Los cambios se aplican de inmediato y se guardan solo en este navegador.</p>
      </header>

      <section aria-labelledby="perfiles" className="card p-5">
        <h2 id="perfiles" className="text-xl font-bold text-petrol">
          Activación rápida
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PROFILES.map((p) => (
            <li key={p.id}>
              <button type="button" className="chip h-full w-full flex-col items-start !rounded-2xl !py-3" onClick={() => prefs.applyProfile(p.id)}>
                <span className="font-bold">{p.title}</span>
                <span className="text-sm font-normal text-slate-600">{p.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Group icon={<Eye aria-hidden className="h-6 w-6" />} title="Ver con mayor facilidad">
          <fieldset className="border-b border-slate-100 py-3">
            <legend className="font-semibold">Tamaño del texto</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {([1, 1.25, 1.5] as const).map((s) => (
                <button key={s} type="button" aria-pressed={prefs.fontScale === s} onClick={() => prefs.set({ fontScale: s })} className={`btn ${prefs.fontScale === s ? 'bg-petrol text-white' : 'btn-secondary'}`}>
                  {s === 1 ? 'Normal' : s === 1.25 ? 'Grande' : 'Muy grande'}
                </button>
              ))}
            </div>
          </fieldset>
          <Toggle k="highContrast" label="Alto contraste" />
          <Toggle k="largeButtons" label="Botones grandes" hint="Botones de al menos 56 píxeles y texto de 18 píxeles." />
          <Toggle k="readableFont" label="Letra de alta legibilidad" hint="Usa la tipografía Atkinson Hyperlegible." />
          <Toggle k="readAloud" label="Ayuda por voz: leer en voz alta" hint="Lo mismo que el botón «Ayuda por voz» de arriba. Usa la voz del navegador; no usa el micrófono." />
        </Group>

        <Group icon={<Lightbulb aria-hidden className="h-6 w-6" />} title="Comprender mejor las instrucciones">
          <Toggle k="simpleLanguage" label="Lenguaje sencillo" hint="Menos detalles técnicos en los resultados." />
          <Toggle k="oneStepAtATime" label="Una instrucción a la vez" />
          <Toggle k="fewerOptions" label="Menos opciones al mismo tiempo" hint="Muestra 2 alternativas en vez de 3." />
          <Toggle k="repeatInstructions" label="Repetir instrucciones" hint="La guía lee cada paso en voz alta al avanzar." />
          <Toggle k="briefExamples" label="Ejemplos breves" />
        </Group>

        <Group icon={<Ear aria-hidden className="h-6 w-6" />} title="Utilizar sin escuchar">
          <Toggle k="transcripts" label="Transcripciones y subtítulos" hint="Muestra lo que escuchó PAUSA y lo que está diciendo." />
          <Toggle k="visualAlerts" label="Alertas visuales" hint="Avisos destacados en pantalla para advertencias importantes." />
          <p className="pt-2 text-sm text-slate-600">Todas las respuestas de PAUSA aparecen siempre por escrito.</p>
        </Group>

        <Group icon={<Keyboard aria-hidden className="h-6 w-6" />} title="Utilizar sin escribir demasiado">
          <Toggle k="voiceSearch" label="Buscar hablando (micrófono)" hint="Muestra el botón de micrófono para dictar tu búsqueda. Es distinto de la Ayuda por voz, que lee en voz alta." />
          <Toggle k="voiceConsent" label="Permiso para usar el micrófono" hint="Si lo apagas, PAUSA vuelve a explicarte cómo funciona la voz antes de encender el micrófono." />
          <Toggle k="quickButtons" label="Botones de respuesta rápida" />
          <Toggle k="keyboardShortcuts" label="Atajos de teclado" />
          {prefs.keyboardShortcuts && (
            <ul className="mt-2 space-y-1 text-sm">
              {SHORTCUTS.map((s) => (
                <li key={s.keys}>
                  <kbd className="rounded-md border border-slate-300 bg-cloud px-2 py-0.5 font-mono">{s.keys}</kbd> {s.description}
                </li>
              ))}
            </ul>
          )}
        </Group>

        <Group icon={<Footprints aria-hidden className="h-6 w-6" />} title="Recibir acompañamiento paso a paso">
          <Toggle k="stepByStep" label="Indicador de progreso" />
          <Toggle k="confirmations" label="Confirmaciones" hint="Pide confirmar antes de avanzar o terminar." />
          <Toggle k="reduceMotion" label="Reducir animaciones" />
        </Group>

        <Group icon={<Volume2 aria-hidden className="h-6 w-6" />} title={`Voz de ${BRAND.name}`}>
          <label className="block py-3">
            <span className="font-semibold">Velocidad de lectura: {prefs.speechRate.toFixed(2)}×</span>
            <input type="range" min={0.6} max={1.4} step={0.05} value={prefs.speechRate} onChange={(e) => prefs.set({ speechRate: Number(e.target.value) })} className="mt-2 w-full accent-teal-dark" />
          </label>
          {voices.length > 0 ? (
            <label className="block py-2">
              <span className="font-semibold">Voz</span>
              <select className="input mt-1" value={activeVoice?.voiceURI ?? ''} onChange={(e) => prefs.set({ voiceURI: e.target.value || null })}>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="py-2 text-sm text-slate-600">No encontramos voces en español en este dispositivo, o el navegador no permite la lectura en voz alta.</p>
          )}
          <button type="button" className="btn-secondary mt-2" onClick={() => speak(`Hola, soy ${BRAND.name}. Así sueno al leer tus resultados.`)}>
            <Volume2 aria-hidden className="h-5 w-5" /> Probar voz
          </button>
        </Group>
      </div>

      <section className="card p-5">
        <h2 className="text-xl font-bold text-petrol">Tus datos</h2>
        <p className="text-slate-700">PAUSA guarda solo estas preferencias y tus comparaciones en este navegador. No guarda grabaciones de voz ni conversaciones.</p>
        <button
          type="button"
          className="btn-danger mt-3"
          onClick={() => {
            clearStoredData();
            setCleared(true);
          }}
        >
          <Trash2 aria-hidden className="h-5 w-5" /> Borrar todo lo guardado
        </button>
        {cleared && (
          <p role="status" className="mt-2 font-semibold text-ok">
            Listo: se borraron tus preferencias y comparaciones.
          </p>
        )}
        <p className="mt-4 text-sm text-slate-600">
          Objetivo de diseño: WCAG 2.2 nivel AA. No es una certificación: aún no realizamos una auditoría formal. Las páginas de las tiendas externas pueden tener barreras que PAUSA no puede corregir.
        </p>
      </section>
    </div>
  );
}
