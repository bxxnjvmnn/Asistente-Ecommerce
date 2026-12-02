import { useState } from 'react';
import { CategoryIcon } from '../features/search/CategoryIcon';

export function ProductImage({ src, alt, category, className = 'h-40' }: { src: string | null; alt: string; category: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} w-full rounded-2xl bg-white object-contain`} />;
  }
  return (
    <div className={`${className} flex w-full items-center justify-center rounded-2xl bg-gradient-to-br from-petrol/5 to-teal-light/20`} role="img" aria-label={`${alt} (sin imagen disponible)`}>
      <CategoryIcon id={category} className="h-16 w-16 text-petrol/40" />
    </div>
  );
}
