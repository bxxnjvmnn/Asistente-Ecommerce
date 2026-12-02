import { detectCategory } from '../categories';
import { normalizeText } from '../text';
import { wordsToDigits } from './numbers';

export interface ParsedPreferences {
  easyToUse: boolean;
  homeDelivery: boolean;
  physicalButtons: boolean;
  largeText: boolean;
  cheap: boolean;
}

export interface ParsedQuery {
  original: string;
  /** Producto buscado, sin muletillas ni presupuesto. Puede quedar vacío. */
  productTerm: string;
  budgetMax: number | null;
  /** Texto donde se detectó el presupuesto (para explicarlo al usuario). */
  budgetText: string | null;
  category: string | null;
  preferences: ParsedPreferences;
  /** Características pedidas explícitamente ("con wifi", "de 9 kilos"). */
  requiredFeatures: string[];
}

interface PreferenceRule {
  key: keyof ParsedPreferences;
  patterns: RegExp[];
  feature?: string;
}

const PREFERENCE_RULES: PreferenceRule[] = [
  { key: 'easyToUse', patterns: [/\b(que sea )?facil(es)? de (usar|ocupar|manejar)\b/, /\bsencill[oa]s?\b/, /\bsimple(s)?\b/, /\bpara (un |una )?(adulto|persona) mayor\b/, /\bfacil\b/] },
  { key: 'homeDelivery', patterns: [/\b(que )?(me )?llegue a (mi |la )?casa\b/, /\bdespacho a domicilio\b/, /\ba domicilio\b/, /\bcon despacho\b/, /\bque lo traigan\b/] },
  { key: 'physicalButtons', patterns: [/\bbotones? fisicos?\b/, /\bcon botones\b/, /\bperillas?\b/, /\bteclas? grandes?\b/, /\bteclas? fisicas?\b/], feature: 'botones físicos' },
  { key: 'largeText', patterns: [/\bletras? grandes?\b/, /\bpantalla grande\b/, /\bnumeros? grandes?\b/, /\bletra grande\b/], feature: 'letras grandes' },
  { key: 'cheap', patterns: [/\b(algo |lo mas |muy )?barat[oa]s?\b/, /\beconomic[oa]s?\b/, /\bbuen precio\b/, /\bque no (sea|salga) (tan )?car[oa]\b/] },
];

const LEADING_FILLERS = [
  /^(hola|buenas|buenos dias|buenas tardes|oye|pausa)[, ]+/,
  /^(por favor )?(yo )?(necesito|necesitaria|quiero|quisiera|busco|estoy buscando|me gustaria|ando buscando|deseo|me interesa|ayudame a (buscar|encontrar|comprar)|buscame|encuentrame|muestrame|quiero comprar|necesito comprar|comprar|buscar)( comprar| buscar| encontrar)?\b ?/,
  /^(un|una|unos|unas|el|la|los|las|algun|alguna|algo de) /,
];

const BUDGET_PREFIX = '(?:hasta|menos de|maximo|max|no mas de|por menos de|que cueste menos de|que no pase de|bajo|presupuesto(?: de)?|alrededor de|unos|unas|por|cerca de|tengo|de)';
const MONEY_UNIT = '(lucas?|luca|mil pesos|mil|k|millones|millon|palos?|pesos|clp)';

/**
 * Extrae un presupuesto en pesos. Reconoce: "300 lucas", "300 mil pesos", "doscientos mil pesos",
 * "200.000", "$250.000", "1 millón", "2 palos". Ignora números con unidades físicas
 * ("55 pulgadas", "9 kilos").
 *
 * @param expectingBudget si PAUSA acaba de preguntar el presupuesto, "hasta 300" se entiende como 300 mil.
 */
export function cleanInput(raw: string): string {
  return normalizeText(raw)
    .replace(/[¿?¡!;:()]+/g, ' ')
    .replace(/[.,](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBudget(rawText: string, expectingBudget = false): { value: number; text: string } | null {
  const text = wordsToDigits(cleanInput(rawText));
  const re = new RegExp(
    `(${BUDGET_PREFIX}\\s+)?(\\$\\s?)?(\\d{1,3}(?:[.\\s]\\d{3})+|\\d+(?:[.,]\\d+)?)\\s*${MONEY_UNIT}?(?=$|[^a-z0-9])`,
    'g',
  );
  let match: RegExpExecArray | null;
  const candidates: { value: number; text: string; strong: boolean }[] = [];
  while ((match = re.exec(text)) !== null) {
    const [full, prefix, dollar, numRaw, unit] = match;
    const after = text.slice(match.index + full.length, match.index + full.length + 14);
    if (!unit && /^\s*(pulgadas?|"|kg|kilos?|litros?|lts?|l\b|gb|tb|cm|mm|metros?|mts?|w\b|watts?|personas?|puertas?|anos?|meses|unidades|und|cuotas?|%|x\b)/.test(after)) {
      continue;
    }
    const hasThousandsSep = /^\d{1,3}(?:[.\s]\d{3})+$/.test(numRaw);
    let value = hasThousandsSep ? Number(numRaw.replace(/[.\s]/g, '')) : Number(numRaw.replace(',', '.'));
    if (!Number.isFinite(value)) continue;
    const u = unit ?? '';
    if (/^(lucas?|luca|mil|mil pesos|k)$/.test(u)) value *= 1000;
    else if (/^(millones|millon|palos?)$/.test(u)) value *= 1_000_000;
    // "1 millon y medio"
    if ((/^(millones|millon|palos?)$/.test(u) || (!u && value >= 1_000_000 && value % 1_000_000 === 0)) && /^\s*y medio/.test(after)) value += 500_000;

    // Cifras grandes sin unidad ("250000", o "doscientos cincuenta mil" ya convertido) son montos.
    const strong = Boolean(dollar) || Boolean(u) || hasThousandsSep || value >= 10_000 || Boolean(prefix && /hasta|menos|maximo|max|presupuesto|no mas|bajo|cueste|pase/.test(prefix));
    if (!strong && !expectingBudget) continue;
    // Respuesta corta a "¿cuánto quieres gastar?": "hasta 300" → 300 mil.
    if (!u && !hasThousandsSep && value > 0 && value < 10_000) value *= 1000;
    if (value < 500) continue;
    candidates.push({ value: Math.round(value), text: full.trim(), strong });
  }
  if (candidates.length === 0) return null;
  // Si hay varios, el mayor suele ser el tope ("entre 200 y 300 lucas").
  const best = candidates.sort((a, b) => b.value - a.value)[0];
  return { value: best.value, text: best.text };
}

function detectPreferences(t: string): { prefs: ParsedPreferences; matched: string[]; features: string[] } {
  const prefs: ParsedPreferences = { easyToUse: false, homeDelivery: false, physicalButtons: false, largeText: false, cheap: false };
  const matched: string[] = [];
  const features: string[] = [];
  for (const rule of PREFERENCE_RULES) {
    for (const p of rule.patterns) {
      const m = t.match(p);
      if (m) {
        prefs[rule.key] = true;
        matched.push(m[0]);
        if (rule.feature && !features.includes(rule.feature)) features.push(rule.feature);
      }
    }
  }
  return { prefs, matched, features };
}

const FEATURE_PATTERNS: { re: RegExp; label: (m: RegExpMatchArray) => string }[] = [
  { re: /\b(\d+(?:[.,]\d+)?)\s*(kg|kilos?)\b/, label: (m) => `${m[1]} kg` },
  { re: /\b(\d+)\s*(pulgadas?|")/, label: (m) => `${m[1]} pulgadas` },
  { re: /\b(\d+)\s*(litros?|lts?)\b/, label: (m) => `${m[1]} litros` },
  { re: /\b(\d+)\s*gb\b/, label: (m) => `${m[1]} GB` },
  { re: /\bcon wi-?fi\b|\bwifi\b/, label: () => 'wifi' },
  { re: /\binalambric[oa]s?\b/, label: () => 'inalámbrico' },
  { re: /\bno frost\b/, label: () => 'no frost' },
  { re: /\binverter\b/, label: () => 'inverter' },
  { re: /\bcarga frontal\b/, label: () => 'carga frontal' },
  { re: /\bcarga superior\b/, label: () => 'carga superior' },
  { re: /\bplegable\b/, label: () => 'plegable' },
  { re: /\bvelcro\b/, label: () => 'velcro' },
  { re: /\bsin gluten\b/, label: () => 'sin gluten' },
  { re: /\b(perro|gato)s? (adulto|cachorro|senior)s?\b/, label: (m) => m[0] },
];

export function parseQuery(raw: string, opts: { expectingBudget?: boolean } = {}): ParsedQuery {
  const normalized = cleanInput(raw);
  const budget = parseBudget(raw, opts.expectingBudget);
  const { prefs, matched, features } = detectPreferences(normalized);

  const requiredFeatures = [...features];
  for (const fp of FEATURE_PATTERNS) {
    const m = wordsToDigits(normalized).match(fp.re);
    if (m) requiredFeatures.push(fp.label(m));
  }

  // Limpia el término del producto.
  let term = wordsToDigits(normalized);
  if (budget) {
    const idx = term.indexOf(budget.text);
    if (idx >= 0) term = term.slice(0, idx) + term.slice(idx + budget.text.length);
    term = term.replace(/\b(que (cueste|valga|salga)|y que cueste|cuesta|presupuesto|pesos?)\b/g, ' ');
  }
  for (const m of matched) term = term.replace(m, ' ');
  term = term.replace(/\s+/g, ' ').trim();
  for (let pass = 0; pass < 3; pass++) {
    for (const f of LEADING_FILLERS) term = term.replace(f, '').trim();
  }
  term = term
    .replace(/\$/g, ' ')
    .replace(/\b(mi|mis|tu|nuestro|nuestra)\b/g, ' ')
    .replace(/\b(por favor|porfa|gracias)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(\s+(que|con|y|de|para|a|en|lo|algo|mas))+$/g, '')
    .replace(/^(que|con|y|de|para|algo|lo)\s+/g, '')
    .trim();

  return {
    original: raw,
    productTerm: term,
    budgetMax: budget?.value ?? null,
    budgetText: budget?.text ?? null,
    category: detectCategory(normalized),
    preferences: prefs,
    requiredFeatures: Array.from(new Set(requiredFeatures)),
  };
}
