import { BRAND } from '@pausa/shared';

/** Logotipo: escudo + símbolo de pausa + nodo tecnológico. Colores y textos desde BRAND (shared/src/brand.ts). */
export function LogoMark({ className = 'h-10 w-10', title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M32 3 7.5 12.2v17.6C7.5 45.6 18 57 32 60.6 46 57 56.5 45.6 56.5 29.8V12.2L32 3Z" fill={BRAND.colors.primary} />
      <path d="M32 8.6 12.6 15.9v13.9c0 12.9 8.2 22.2 19.4 25.2 11.2-3 19.4-12.3 19.4-25.2V15.9L32 8.6Z" fill={BRAND.colors.secondary} />
      <rect x="22" y="21" width="7.2" height="22" rx="3.2" fill="#FFFFFF" />
      <rect x="34.8" y="21" width="7.2" height="22" rx="3.2" fill="#FFFFFF" />
      <circle cx="32" cy="14.6" r="2.6" fill={BRAND.colors.accent} />
      <path d="M32 17.2v3" stroke={BRAND.colors.accent} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ compact = false, taglineClass = 'block' }: { compact?: boolean; taglineClass?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={compact ? 'h-8 w-8' : 'h-10 w-10'} />
      <span className="leading-tight">
        <span className="block text-xl font-extrabold tracking-tight text-petrol">
          {BRAND.name}
          {BRAND.suffix && <span className="text-teal-dark"> {BRAND.suffix}</span>}
        </span>
        {!compact && <span className={`${taglineClass} text-xs font-medium text-slate-600`}>{BRAND.tagline}</span>}
      </span>
    </span>
  );
}
