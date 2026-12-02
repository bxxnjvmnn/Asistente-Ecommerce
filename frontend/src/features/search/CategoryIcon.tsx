import { Accessibility, Apple, Armchair, Dog, Footprints, Hammer, Laptop, Package, PersonWalkingCane, Refrigerator, Shirt, Sparkles } from 'lucide-react';

export const CATEGORY_ICONS: Record<string, typeof Package> = {
  tecnologia: Laptop,
  electrodomesticos: Refrigerator,
  hogar: Armchair,
  supermercado: Apple,
  vestuario: Shirt,
  calzado: Footprints,
  mascotas: Dog,
  ferreteria: Hammer,
  'cuidado-personal': Sparkles,
  movilidad: PersonWalkingCane,
  'ayudas-tecnicas': Accessibility,
  otros: Package,
};

export function CategoryIcon({ id, className = 'h-8 w-8 shrink-0 text-teal-dark' }: { id: string | null; className?: string }) {
  const Icon = CATEGORY_ICONS[id ?? 'otros'] ?? Package;
  return <Icon aria-hidden className={className} />;
}
