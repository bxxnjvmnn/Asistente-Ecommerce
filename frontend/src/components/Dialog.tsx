import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: 'md' | 'lg';
}

/**
 * Diálogo modal accesible sobre <dialog>: atrapa el foco, se cierra con Escape
 * y devuelve el foco al elemento que lo abrió.
 */
export function Dialog({ open, onClose, title, description, children, size = 'md' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
      (opener.current as HTMLElement | null)?.focus?.();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`m-auto w-[calc(100%-1.5rem)] ${size === 'lg' ? 'max-w-3xl' : 'max-w-xl'} rounded-3xl bg-white p-0 text-ink shadow-2xl`}
    >
      {open && (
        <div className="max-h-[85vh] overflow-y-auto p-6 sm:p-8">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-2xl font-bold text-petrol">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-slate-600">
                  {description}
                </p>
              )}
            </div>
            <button type="button" onClick={onClose} className="btn-ghost shrink-0 !px-3" aria-label="Cerrar">
              <X aria-hidden className="h-6 w-6" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
