import { HelpCircle } from 'lucide-react';
import { useId, useState } from 'react';
import { usePreferences } from '../../store/preferences';
import { LESSONS } from './lessons';

/** Botón "¿Qué significa?" que despliega una explicación breve en el mismo lugar. */
export function MicroLesson({ id, label }: { id: keyof typeof LESSONS; label?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const briefExamples = usePreferences((s) => s.briefExamples);
  const lesson = LESSONS[id];
  if (!lesson) return null;
  return (
    <span className="inline">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-sm font-semibold text-teal-dark underline decoration-2 underline-offset-2 hover:bg-teal-light/20"
      >
        <HelpCircle aria-hidden className="h-4 w-4" />
        {label ?? lesson.title}
      </button>
      {open && (
        <span id={panelId} role="note" className="mt-2 block rounded-2xl bg-teal-light/15 p-3 text-base text-ink">
          <strong className="block text-petrol">{lesson.title}</strong>
          {lesson.body}
          {briefExamples && lesson.example && <span className="mt-1 block text-slate-600">Ejemplo: {lesson.example}</span>}
        </span>
      )}
    </span>
  );
}
