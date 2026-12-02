import { normalizeText } from './text';

export interface Category {
  id: string;
  label: string;
  /** Búsqueda sugerida al tocar la categoría (acceso rápido, no restricción). */
  sampleQuery: string;
  keywords: string[];
}

/** Accesos rápidos. El buscador acepta cualquier producto, esté o no aquí. */
export const CATEGORIES: Category[] = [
  { id: 'tecnologia', label: 'Tecnología', sampleQuery: 'celular fácil de usar', keywords: ['celular', 'telefono', 'smartphone', 'notebook', 'computador', 'tablet', 'audifono', 'impresora', 'monitor', 'parlante', 'smartwatch', 'reloj inteligente'] },
  { id: 'electrodomesticos', label: 'Electrodomésticos', sampleQuery: 'lavadora', keywords: ['lavadora', 'secadora', 'refrigerador', 'refri', 'freezer', 'microondas', 'horno', 'hervidor', 'televisor', 'tele', 'tv', 'smart tv', 'aspiradora', 'estufa', 'calefactor', 'ventilador', 'cocina', 'lavavajilla', 'licuadora', 'cafetera', 'plancha', 'aire acondicionado'] },
  { id: 'hogar', label: 'Hogar', sampleQuery: 'sábanas de algodón', keywords: ['sabana', 'colchon', 'cama', 'almohada', 'sillon', 'sofa', 'mesa', 'silla', 'cortina', 'olla', 'sarten', 'utensilio', 'vajilla', 'toalla', 'lampara', 'organizador'] },
  { id: 'supermercado', label: 'Supermercado', sampleQuery: 'aceite de oliva', keywords: ['aceite', 'arroz', 'leche', 'cafe', 'te ', 'azucar', 'harina', 'fideo', 'detergente', 'papel higienico', 'conserva', 'galleta', 'cereal', 'yogur', 'pan'] },
  { id: 'vestuario', label: 'Vestuario', sampleQuery: 'chaqueta impermeable', keywords: ['chaqueta', 'polera', 'pantalon', 'camisa', 'parka', 'polar', 'vestido', 'calcetin', 'pijama', 'abrigo', 'sweater', 'chaleco'] },
  { id: 'calzado', label: 'Calzado', sampleQuery: 'zapatos con velcro', keywords: ['zapato', 'zapatilla', 'bota', 'sandalia', 'pantufla', 'calzado', 'velcro'] },
  { id: 'mascotas', label: 'Mascotas', sampleQuery: 'alimento para perro', keywords: ['perro', 'gato', 'mascota', 'alimento para', 'arena sanitaria', 'collar', 'correa', 'cama para perro'] },
  { id: 'ferreteria', label: 'Ferretería', sampleQuery: 'taladro inalámbrico', keywords: ['taladro', 'martillo', 'destornillador', 'herramienta', 'pintura', 'escalera', 'ampolleta', 'alargador', 'candado', 'llave'] },
  { id: 'cuidado-personal', label: 'Cuidado personal', sampleQuery: 'cepillo de dientes eléctrico', keywords: ['shampoo', 'crema', 'cepillo', 'afeitadora', 'secador de pelo', 'perfume', 'jabon', 'desodorante', 'termometro', 'tensiometro', 'pastillero'] },
  { id: 'movilidad', label: 'Movilidad', sampleQuery: 'silla de ruedas', keywords: ['silla de ruedas', 'andador', 'baston', 'scooter', 'muleta', 'burrito', 'rollator'] },
  { id: 'ayudas-tecnicas', label: 'Ayudas técnicas', sampleQuery: 'barra de apoyo para baño', keywords: ['barra de apoyo', 'alza wc', 'audifono para sordera', 'lupa', 'silla de ducha', 'asiento de ducha', 'pinza alcanzadora', 'cojin antiescaras', 'colchon antiescaras', 'pastillero', 'telefono para adulto mayor', 'teclas grandes'] },
  { id: 'otros', label: 'Otros productos', sampleQuery: '', keywords: [] },
];

/** Detecta categoría por palabras clave. Ayudas técnicas y movilidad se revisan primero. */
export function detectCategory(text: string): string | null {
  const t = ` ${normalizeText(text)} `;
  const order = ['ayudas-tecnicas', 'movilidad', 'mascotas', 'electrodomesticos', 'tecnologia', 'calzado', 'vestuario', 'ferreteria', 'cuidado-personal', 'supermercado', 'hogar'];
  for (const id of order) {
    const cat = CATEGORIES.find((c) => c.id === id)!;
    if (cat.keywords.some((k) => t.includes(normalizeText(k).length <= 4 ? ` ${normalizeText(k)} ` : normalizeText(k)))) return id;
  }
  return null;
}

export function categoryLabel(id: string | null | undefined): string {
  if (!id) return 'Otros productos';
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}
