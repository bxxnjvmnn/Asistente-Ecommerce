import { describe, expect, it } from 'vitest';
import { initialContext, respond, type ConversationContext } from '../features/conversation/engine';
import { LAVADORAS, product, ranked } from './fixtures';

const withResults = (over: Partial<ConversationContext> = {}): ConversationContext => ({ ...initialContext(), visible: ranked(), ...over });

describe('Motor conversacional (ejemplos de la sección 22)', () => {
  it('"Necesito una lavadora" → pregunta el presupuesto', () => {
    const r = respond('Necesito una lavadora', initialContext());
    expect(r.reply).toMatch(/¿Cuánto te gustaría gastar como máximo\?/);
    expect(r.context.awaitingBudget).toBe(true);
    expect(r.actions).toEqual([]);
  });

  it('"Hasta 300 lucas" → busca con presupuesto', () => {
    const first = respond('Necesito una lavadora', initialContext());
    const ctx = { ...initialContext(), ...first.context };
    const r = respond('Hasta 300 lucas', ctx);
    expect(r.actions[0]).toMatchObject({ type: 'search', budgetMax: 300_000, query: 'Necesito una lavadora' });
  });

  it.each([
    ['300 mil pesos', 300_000],
    ['doscientos mil pesos', 200_000],
    ['200.000', 200_000],
    ['hasta 300', 300_000],
  ])('respuesta de presupuesto "%s"', (text, value) => {
    const r = respond(text, { ...initialContext(), awaitingBudget: true, pendingQuery: 'lavadora' });
    expect(r.actions[0]).toMatchObject({ type: 'search', budgetMax: value });
  });

  it('"algo barato" como respuesta busca lo más económico', () => {
    const r = respond('algo barato', { ...initialContext(), awaitingBudget: true, pendingQuery: 'lavadora' });
    expect(r.actions[0]).toMatchObject({ type: 'search', preferences: { cheap: true } });
  });

  it('"No tengo un límite" busca sin presupuesto', () => {
    const r = respond('No tengo un límite', { ...initialContext(), awaitingBudget: true, pendingQuery: 'lavadora' });
    expect(r.actions[0]).toMatchObject({ type: 'search', budgetMax: null });
  });

  it('con presupuesto en la frase, busca de inmediato', () => {
    const r = respond('Quiero comprar un televisor por menos de 250 mil pesos', initialContext());
    expect(r.actions[0]).toMatchObject({ type: 'search', budgetMax: 250_000 });
  });

  it('"¿Cuál es más económica?" usa los precios obtenidos', () => {
    const r = respond('¿Cuál es más económica?', withResults());
    const cheapest = ranked().findIndex((x) => x.product.id === 'l3') + 1;
    expect(r.reply).toContain(`opción ${cheapest}`);
    expect(r.reply).toContain('199.990');
  });

  it('"¿Cuál es más fácil de usar?" solo con características informadas', () => {
    const r = respond('¿Cuál es más fácil de usar?', withResults());
    expect(r.reply).toMatch(/botones físicos|uso sencillo/);
    const none = respond('¿Cuál es más fácil de usar?', withResults({ visible: ranked([product({ id: 'z', title: 'Lavadora X', price: 1000 })]) }));
    expect(none.reply).toMatch(/no describen/);
  });

  it('"Quiero la segunda" selecciona la segunda alternativa', () => {
    const ctx = withResults();
    const r = respond('Quiero la segunda', ctx);
    expect(r.actions[0]).toEqual({ type: 'select', productId: ctx.visible[1].product.id });
  });

  it('"Quiero una lavadora" con resultados NO se confunde con "la primera"', () => {
    const r = respond('Quiero una lavadora', withResults());
    expect(r.intent).toBe('search');
  });

  it('"Ayúdame a comprarla" prepara la guía del producto elegido', () => {
    const ctx = withResults({ selectedId: 'l2' });
    const r = respond('Ayúdame a comprarla', ctx);
    expect(r.actions).toContainEqual({ type: 'start_guide', productId: 'l2' });
  });

  it('"Ayúdame a comprarla" sin selección pregunta cuál', () => {
    const r = respond('Ayúdame a comprarla', withResults());
    expect(r.reply).toMatch(/¿Cuál opción/);
  });

  it('"No encuentro el botón" durante la guía entrega ayuda', () => {
    const r = respond('No encuentro el botón', { ...initialContext(), guideActive: true });
    expect(r.actions).toEqual([{ type: 'guide', op: 'help' }]);
  });

  it('"Me aparece otra cosa" muestra situaciones', () => {
    expect(respond('me aparece otra cosa', { ...initialContext(), guideActive: true }).actions).toEqual([{ type: 'guide', op: 'situations' }]);
  });

  it('"Ya lo hice" avanza la guía', () => {
    expect(respond('Ya lo hice', { ...initialContext(), guideActive: true }).actions).toEqual([{ type: 'guide', op: 'next' }]);
  });

  it('"El vendedor me pide una transferencia" genera advertencia', () => {
    const r = respond('El vendedor me pide una transferencia', withResults());
    expect(r.intent).toBe('security');
    expect(r.actions[0]).toMatchObject({ type: 'risk' });
  });

  it('cambiar el presupuesto no vuelve a buscar', () => {
    const r = respond('y si tengo 400 lucas', withResults());
    expect(r.actions).toEqual([{ type: 'set_budget', budgetMax: 400_000 }]);
  });

  it('pregunta por característica no informada', () => {
    const r = respond('¿la primera tiene wifi?', withResults());
    expect(r.reply).toMatch(/no informa/);
  });

  it('entrada incomprensible → pregunta sencilla', () => {
    expect(respond('mmm', initialContext()).reply).toMatch(/¿Qué producto buscas\?/);
  });

  it('no inventa: la respuesta sobre precio menciona datos faltantes', () => {
    const r = respond('cuál es más barata', withResults({ visible: ranked([...LAVADORAS, product({ id: 'np', title: 'Lavadora sin precio', price: null })]) }));
    expect(r.reply).toMatch(/no informa su precio/);
  });
});
