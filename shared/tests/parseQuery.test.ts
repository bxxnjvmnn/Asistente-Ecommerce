import { describe, expect, it } from 'vitest';
import { parseBudget, parseQuery, wordsToDigits } from '../src';

describe('parseBudget — expresiones chilenas', () => {
  it.each([
    ['hasta 300 lucas', 300_000],
    ['300 mil pesos', 300_000],
    ['doscientos mil pesos', 200_000],
    ['200.000', 200_000],
    ['$250.000', 250_000],
    ['menos de 250 mil', 250_000],
    ['tengo como 1 millón', 1_000_000],
    ['un millón y medio de pesos', 1_500_000],
    ['doscientos cincuenta mil', 250_000],
    ['2 palos', 2_000_000],
    ['que no pase de 150k', 150_000],
  ])('%s → %d', (text, expected) => {
    expect(parseBudget(text)?.value).toBe(expected);
  });

  it('no confunde medidas con presupuesto', () => {
    expect(parseBudget('televisor de 55 pulgadas')).toBeNull();
    expect(parseBudget('lavadora de 9 kilos')).toBeNull();
    expect(parseBudget('celular de 128 gb')).toBeNull();
  });

  it('"hasta 300" se entiende como 300 mil solo si PAUSA preguntó el presupuesto', () => {
    expect(parseBudget('hasta 300', true)?.value).toBe(300_000);
    expect(parseBudget('300', false)).toBeNull();
  });

  it('convierte números en palabras', () => {
    expect(wordsToDigits('trescientos mil')).toBe('300000');
    expect(wordsToDigits('quiero una lavadora')).toBe('quiero una lavadora');
    expect(wordsToDigits('treinta y cinco mil')).toBe('35000');
  });
});

describe('parseQuery', () => {
  it('ejemplo principal de la demo', () => {
    const q = parseQuery('Necesito una lavadora fácil de usar que cueste menos de 300 mil pesos');
    expect(q.productTerm).toBe('lavadora');
    expect(q.budgetMax).toBe(300_000);
    expect(q.preferences.easyToUse).toBe(true);
    expect(q.category).toBe('electrodomesticos');
  });

  it('celular con letras grandes', () => {
    const q = parseQuery('Busco un celular con letras grandes');
    expect(q.productTerm).toBe('celular');
    expect(q.preferences.largeText).toBe(true);
    expect(q.requiredFeatures).toContain('letras grandes');
    expect(q.category).toBe('tecnologia');
  });

  it('alimentos para mascotas', () => {
    const q = parseQuery('Necesito alimentos para mi perro');
    expect(q.productTerm).toBe('alimentos para perro');
    expect(q.category).toBe('mascotas');
  });

  it('silla de ruedas → movilidad', () => {
    const q = parseQuery('Busco una silla de ruedas');
    expect(q.productTerm).toBe('silla de ruedas');
    expect(q.category).toBe('movilidad');
  });

  it('televisor con presupuesto y algo barato + llegue a casa', () => {
    const q = parseQuery('Quiero comprar un televisor por menos de 250 mil pesos, algo barato y que llegue a mi casa');
    expect(q.productTerm).toBe('televisor');
    expect(q.budgetMax).toBe(250_000);
    expect(q.preferences.cheap).toBe(true);
    expect(q.preferences.homeDelivery).toBe(true);
  });

  it('acepta productos fuera de categorías predefinidas', () => {
    const q = parseQuery('busco un telescopio para principiantes');
    expect(q.productTerm).toBe('telescopio para principiantes');
    expect(q.category).toBeNull();
  });

  it('extrae características con medidas', () => {
    const q = parseQuery('lavadora de 9 kilos');
    expect(q.requiredFeatures).toContain('9 kg');
    expect(q.budgetMax).toBeNull();
  });
});
