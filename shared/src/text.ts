/** Minúsculas, sin tildes, espacios colapsados. Conserva la ñ como n. */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'con', 'para',
  'por', 'en', 'a', 'al', 'que', 'mi', 'mis', 'su', 'sus', 'se', 'es', 'lo', 'le', 'muy', 'mas',
]);

/** Raíz muy simple para comparar singular/plural en español. */
export function stem(word: string): string {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/** Distancia de Levenshtein (para detectar dominios que imitan marcas). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/**
 * Sinónimos que usan las tiendas en sus títulos (ya en forma de `tokenize`: sin tildes y en singular).
 * Caso real (2026-12-03): Paris, Ripley, Hites y abc titulan "SMART TV LG 50\"…", nunca "televisor".
 */
const SYNONYM_GROUPS: string[][] = [
  ['televisor', 'televisore', 'tv', 'television', 'tele'],
  ['celular', 'smartphone', 'telefono', 'iphone'],
  ['notebook', 'laptop', 'portatil'],
  ['computador', 'pc', 'notebook', 'desktop'],
  ['refrigerador', 'refri', 'refrigeradora', 'frigorifico', 'nevera'],
  ['audifono', 'auricular'],
  ['zapatilla', 'sneaker'],
  ['polera', 'camiseta'],
  ['parka', 'chaqueta', 'casaca'],
  ['impresora', 'multifuncional'],
];
const SYNONYMS = new Map<string, Set<string>>();
for (const g of SYNONYM_GROUPS) for (const w of g) SYNONYMS.set(w, new Set([...(SYNONYMS.get(w) ?? []), ...g]));

/** ¿La palabra `w` del título corresponde a la palabra buscada `x` (igual o sinónimo)? Ambas ya pasadas por `tokenize`. */
export function sameTerm(x: string, w: string): boolean {
  return w === x || Boolean(SYNONYMS.get(x)?.has(w));
}
