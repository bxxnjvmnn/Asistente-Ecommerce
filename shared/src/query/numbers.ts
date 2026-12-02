/**
 * Convierte números escritos en palabras (español) a dígitos dentro de un texto ya normalizado
 * (minúsculas, sin tildes). Ej.: "doscientos cincuenta mil pesos" → "250000 pesos".
 */
const UNITS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
};
const HUNDREDS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600,
  seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800,
  novecientos: 900, novecientas: 900,
};

function isNumberWord(w: string): boolean {
  return w in UNITS || w in HUNDREDS || w === 'mil' || w === 'millon' || w === 'millones';
}

export function wordsToDigits(text: string): string {
  const tokens = text.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    // "un" / "una" solos son artículos ("una lavadora"): solo cuentan si sigue otra palabra numérica.
    const isArticle = (tok === 'un' || tok === 'una' || tok === 'uno') && !(tokens[i + 1] && isNumberWord(tokens[i + 1]));
    // "300 mil" ya tiene dígitos: se deja "mil" como multiplicador para el parser de montos.
    const prevIsDigit = out.length > 0 && /^\d[\d.,]*$/.test(out[out.length - 1]);
    const isMultiplierAfterDigits = (tok === 'mil' || tok === 'millon' || tok === 'millones') && prevIsDigit;
    const startsNumber = isNumberWord(tok) && !isArticle && !isMultiplierAfterDigits;
    if (!startsNumber) {
      out.push(tok);
      i++;
      continue;
    }
    let total = 0;
    let current = 0;
    let consumed = 0;
    let j = i;
    while (j < tokens.length) {
      const w = tokens[j];
      if (w === 'y' && tokens[j + 1] && tokens[j + 1] in UNITS && consumed > 0) {
        j++;
        continue;
      }
      if (w in UNITS) current += UNITS[w];
      else if (w in HUNDREDS) current += HUNDREDS[w];
      else if (w === 'mil') {
        total += (current || 1) * 1000;
        current = 0;
      } else if (w === 'millon' || w === 'millones') {
        total = (total + (current || 1)) * 1_000_000;
        current = 0;
      } else break;
      consumed++;
      j++;
    }
    out.push(String(total + current));
    i = j;
  }
  return out.join(' ');
}
