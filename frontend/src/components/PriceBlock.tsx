import { CONFIRM_LABEL, formatCLP, type ProductResult } from '@pausa/shared';
import { CreditCard } from 'lucide-react';
import { MicroLesson } from '../features/education/MicroLesson';

export function PriceBlock({ product, large = false }: { product: ProductResult; large?: boolean }) {
  const cardConditions = product.priceConditions.filter((c) => c.requiresStoreCard && c.price !== null);
  const otherConditions = product.priceConditions.filter((c) => !c.requiresStoreCard);
  return (
    <div>
      {product.price !== null ? (
        <p className={`${large ? 'text-4xl' : 'text-3xl'} font-extrabold tracking-tight text-petrol`}>
          {formatCLP(product.price)}
          <span className="sr-only"> pesos chilenos</span>
        </p>
      ) : (
        <p className="text-lg font-bold text-warn-ink">
          Precio no informado por la tienda
          <span className="block text-sm font-medium text-slate-600">{CONFIRM_LABEL}</span>
        </p>
      )}
      {product.originalPrice !== null && product.price !== null && (
        <p className="text-slate-600">
          Antes: <s>{formatCLP(product.originalPrice)}</s>
        </p>
      )}
      {cardConditions.map((c, i) => (
        <p key={i} className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-700">
          <CreditCard aria-hidden className="h-4 w-4" /> {formatCLP(c.price)} solo pagando con tarjeta de la tienda
          <MicroLesson id="cardPrice" label="¿Qué significa?" />
        </p>
      ))}
      {otherConditions.map((c, i) => (
        <p key={`o${i}`} className="mt-1 text-sm text-slate-700">
          Condición: {c.label}
        </p>
      ))}
    </div>
  );
}
