import { normalizeText } from '@pausa/shared';
import { CookingPot, Headphones, Laptop, Microwave, Refrigerator, Smartphone, Tv, WashingMachine, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { CATEGORY_ICONS } from '../features/search/CategoryIcon';

/** Ícono de respaldo según el tipo de producto (el título manda sobre la categoría). */
const BY_TITLE: [RegExp, LucideIcon][] = [
  [/\b(televisor|smart ?tv|tv|tele)\b/, Tv],
  [/\b(celular|smartphone|telefono|iphone|galaxy)\b/, Smartphone],
  [/\b(lavadora|secadora|lavaseca)\b/, WashingMachine],
  [/\b(microondas)\b/, Microwave],
  [/\b(refrigerador|freezer|congelador)\b/, Refrigerator],
  [/\b(notebook|computador|laptop|tablet)\b/, Laptop],
  [/\b(audifonos|parlante)\b/, Headphones],
  [/\b(hervidor|olla|freidora|cocina)\b/, CookingPot],
];

export function iconFor(title: string, category: string | null): LucideIcon {
  const t = normalizeText(title);
  return BY_TITLE.find(([re]) => re.test(t))?.[1] ?? CATEGORY_ICONS[category ?? 'otros'] ?? CATEGORY_ICONS.otros;
}

export function ProductImage({ src, alt, category, className = 'h-44' }: { src: string | null; alt: string; category: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} w-full bg-white object-contain p-3`} />;
  }
  const Icon = iconFor(alt, category);
  return (
    <div className={`${className} flex w-full items-center justify-center bg-gradient-to-br from-petrol/5 via-white to-teal-light/25`} role="img" aria-label={`${alt} (sin imagen disponible)`}>
      <Icon aria-hidden className="h-16 w-16 text-petrol/35" strokeWidth={1.5} />
    </div>
  );
}
