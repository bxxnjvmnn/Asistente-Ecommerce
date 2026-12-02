import {
  analyzeText,
  cheapestOf,
  evidencedEaseFeatures,
  explainDifferences,
  formatCLP,
  normalizeText,
  parseBudget,
  parseQuery,
  type ParsedQuery,
  type RankedProduct,
} from '@pausa/shared';

/**
 * Motor conversacional de PAUSA basado en REGLAS, intenciones y contexto.
 * No es IA generativa: no inventa respuestas, solo usa los datos de las tiendas.
 * Está aislado tras `respond()` para poder reemplazarlo más adelante por un agente
 * de voz (p. ej. ElevenLabs Agents) sin cambiar la interfaz.
 */

export type Intent =
  | 'greeting'
  | 'help'
  | 'search'
  | 'budget_answer'
  | 'budget_change'
  | 'ask_cheapest'
  | 'ask_easiest'
  | 'ask_shipping'
  | 'ask_feature'
  | 'select'
  | 'compare'
  | 'show_more'
  | 'buy_help'
  | 'guide_next'
  | 'guide_back'
  | 'guide_repeat'
  | 'guide_help'
  | 'guide_other'
  | 'security'
  | 'read_options'
  | 'unknown';

export type EngineAction =
  | { type: 'search'; query: string; budgetMax: number | null; preferences: Partial<ParsedQuery['preferences']> }
  | { type: 'set_budget'; budgetMax: number | null }
  | { type: 'select'; productId: string }
  | { type: 'compare'; productIds: string[] }
  | { type: 'show_more' }
  | { type: 'start_guide'; productId: string }
  | { type: 'guide'; op: 'next' | 'back' | 'repeat' | 'help' | 'situations' }
  | { type: 'risk'; text: string }
  | { type: 'read_options' };

export interface ConversationContext {
  awaitingBudget: boolean;
  pendingQuery: string | null;
  pendingPreferences: Partial<ParsedQuery['preferences']>;
  /** Alternativas visibles, en el mismo orden que ve el usuario. */
  visible: RankedProduct[];
  selectedId: string | null;
  guideActive: boolean;
  budgetMax: number | null;
  simpleLanguage: boolean;
}

export interface EngineResult {
  intent: Intent;
  reply: string;
  actions: EngineAction[];
  quickReplies: string[];
  context: Partial<ConversationContext>;
}

export const BUDGET_QUICK_REPLIES = ['Hasta 100 mil pesos', 'Hasta 300 mil pesos', 'Hasta 500 mil pesos', 'No tengo un límite'];

// Palabras ordinales en cualquier parte; números solo tras "la/el/opción/número"
// (así "quiero una lavadora" o "de dos puertas" no se confunden con una selección).
const ORDINALS: [RegExp, number][] = [
  [/\b(primer[ao]?|(la|el|opcion|numero) (1|1ra|1ro|uno|una))\b/, 0],
  [/\b(segund[ao]|(la|el|opcion|numero) (2|2da|2do|dos))\b/, 1],
  [/\b(tercer[ao]?|(la|el|opcion|numero) (3|3ra|3ro|tres))\b/, 2],
  [/\b(cuart[ao]|(la|el|opcion|numero) (4|cuatro))\b/, 3],
  [/\b(quint[ao]|(la|el|opcion|numero) (5|cinco))\b/, 4],
  [/\b(ultim[ao])\b/, -1],
];

function ordinalIndex(t: string, count: number): number | null {
  for (const [re, i] of ORDINALS) if (re.test(t)) return i === -1 ? count - 1 : i;
  return null;
}

function has(t: string, ...res: RegExp[]) {
  return res.some((r) => r.test(t));
}

function describe(r: RankedProduct, i: number): string {
  return `Opción ${i + 1}: ${r.product.title}, ${r.product.price !== null ? formatCLP(r.product.price) : 'precio no informado'}, en ${r.product.merchant.name}`;
}

export function initialContext(): ConversationContext {
  return { awaitingBudget: false, pendingQuery: null, pendingPreferences: {}, visible: [], selectedId: null, guideActive: false, budgetMax: null, simpleLanguage: false };
}

export function respond(input: string, ctx: ConversationContext): EngineResult {
  const raw = input.trim();
  const t = normalizeText(raw).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const out = (intent: Intent, reply: string, actions: EngineAction[] = [], quickReplies: string[] = [], context: Partial<ConversationContext> = {}): EngineResult => ({ intent, reply, actions, quickReplies, context });

  if (!t) return out('unknown', '¿Qué producto necesitas? Puedes escribirlo o decirlo con el micrófono.');

  // 1) Seguridad: siempre primero. Si alguien pide pagos externos, claves o códigos, se advierte.
  const risk = analyzeText(raw);
  const mentionsRequest = has(t, /\b(me (pide|pidio|piden|pidieron|dice|dijo|escribio|mando|llego)|vendedor|mensaje|correo|whatsapp|llamaron|link|enlace)\b/);
  if (risk.some((s) => s.severity >= 3) || (mentionsRequest && has(t, /\b(transferencia|transferir|deposito|codigo|clave|contrasena|tarjeta|cuenta rut)\b/))) {
    return out(
      'security',
      'Detente un momento. Revisemos ese mensaje juntos: te muestro qué señales de riesgo encontré.',
      [{ type: 'risk', text: raw }],
      ['¿Qué hago ahora?', 'Seguir con mi compra'],
    );
  }

  // 2) Guía de compra activa.
  if (ctx.guideActive) {
    if (has(t, /\b(ya lo hice|listo|lista|hecho|siguiente|continuar|sigamos|ya esta|ok|ya)\b/) && !has(t, /\bno\b/)) return out('guide_next', 'Muy bien. Vamos al siguiente paso.', [{ type: 'guide', op: 'next' }]);
    if (has(t, /\bno (lo )?encuentro\b/, /\bno (lo )?veo\b/, /\bdonde (esta|aparece)\b/, /\bno aparece\b/)) return out('guide_help', 'Te doy más detalles para encontrarlo.', [{ type: 'guide', op: 'help' }]);
    if (has(t, /\b(me aparece|aparece|sale|salio) (otra cosa|algo distinto|otro)\b/, /\bpantalla (distinta|rara)\b/, /\bno reconozco\b/)) return out('guide_other', 'Dime qué ves en la pantalla y te digo qué hacer.', [{ type: 'guide', op: 'situations' }]);
    if (has(t, /\b(repite|repetir|otra vez|de nuevo|no entendi)\b/)) return out('guide_repeat', 'Te lo repito.', [{ type: 'guide', op: 'repeat' }]);
    if (has(t, /\b(volver|atras|anterior|regresar)\b/)) return out('guide_back', 'Volvemos al paso anterior.', [{ type: 'guide', op: 'back' }]);
  }

  // 3) Respuesta al presupuesto que PAUSA preguntó.
  if (ctx.awaitingBudget && ctx.pendingQuery) {
    if (has(t, /\b(no tengo (un )?(limite|presupuesto)|da igual|no se|lo que sea|cualquier(a)?|sin limite|no importa)\b/)) {
      return out('budget_answer', `Perfecto. Busco ${parseQuery(ctx.pendingQuery).productTerm || ctx.pendingQuery} en diferentes tiendas.`, [{ type: 'search', query: ctx.pendingQuery, budgetMax: null, preferences: ctx.pendingPreferences }], [], { awaitingBudget: false, pendingQuery: null, budgetMax: null });
    }
    const b = parseBudget(raw, true);
    if (b) {
      return out('budget_answer', `Entendido: hasta ${formatCLP(b.value)}. Estoy buscando en diferentes tiendas.`, [{ type: 'search', query: ctx.pendingQuery, budgetMax: b.value, preferences: ctx.pendingPreferences }], [], { awaitingBudget: false, pendingQuery: null, budgetMax: b.value });
    }
    if (has(t, /\b(barat[oa]|economic[oa])\b/)) {
      return out('budget_answer', 'Busco las opciones más económicas.', [{ type: 'search', query: ctx.pendingQuery, budgetMax: null, preferences: { ...ctx.pendingPreferences, cheap: true } }], [], { awaitingBudget: false, pendingQuery: null });
    }
  }

  const hasResults = ctx.visible.length > 0;

  // 4) Preguntas sobre los resultados (sin volver a buscar).
  if (hasResults) {
    const budgetChange = has(t, /\b(presupuesto|tengo|hasta|maximo|menos de|y si)\b/) ? parseBudget(raw, has(t, /\b(presupuesto|tengo|hasta)\b/)) : null;
    if (budgetChange && !parseQuery(raw).productTerm.match(/[a-z]{4,}/)) {
      return out('budget_change', `Ajusté tu presupuesto a ${formatCLP(budgetChange.value)}. Reordené las alternativas sin hacer una búsqueda nueva.`, [{ type: 'set_budget', budgetMax: budgetChange.value }], [], { budgetMax: budgetChange.value });
    }

    if (has(t, /\b(mas (barat[ao]|economic[ao])|menos car[ao]|cuesta menos|menor precio|mas conveniente)\b/)) {
      const products = ctx.visible.map((r) => r.product);
      const c = cheapestOf(products);
      if (!c) return out('ask_cheapest', 'Ninguna de estas tiendas informa el precio, así que no puedo compararlas. Debes confirmar el precio en cada comercio.');
      const i = products.indexOf(c);
      const unknown = products.filter((p) => p.price === null).length;
      return out('ask_cheapest', `La más económica es la opción ${i + 1}: ${c.title}, a ${formatCLP(c.price)} en ${c.merchant.name}.${unknown ? ` Ojo: ${unknown === 1 ? 'una opción no informa' : `${unknown} opciones no informan`} su precio.` : ''} El despacho podría cambiar el total.`, [{ type: 'select', productId: c.id }], [`Quiero la ${['primera', 'segunda', 'tercera', 'cuarta', 'quinta'][i] ?? 'opción'}`, 'Ayúdame a comprarla']);
    }

    if (has(t, /\b(mas facil|mas sencill[ao]|mas simple|facil de usar)\b/) && !has(t, /\b(busco|necesito|quiero comprar)\b/)) {
      const withEase = ctx.visible.map((r, i) => ({ i, r, ease: evidencedEaseFeatures(r.product) })).filter((x) => x.ease.length > 0).sort((a, b) => b.ease.length - a.ease.length);
      if (!withEase.length) return out('ask_easiest', 'Las tiendas no describen características de facilidad de uso en estas opciones, así que no puedo decir cuál es más fácil. Puedes revisar la ficha o preguntar en el comercio.');
      const best = withEase[0];
      return out('ask_easiest', `Según lo que informan las tiendas, la opción ${best.i + 1} parece más fácil de usar: menciona ${best.ease.join(' y ')}.${withEase.length < ctx.visible.length ? ' Las otras no informan este tipo de características.' : ''}`, [{ type: 'select', productId: best.r.product.id }], ['Ayúdame a comprarla', '¿Cuál es más económica?']);
    }

    if (has(t, /\b(despacho|envio|llega a (mi )?casa|a domicilio)\b/) && has(t, /\b(cual|tiene|gratis|cuanto)\b/)) {
      const free = ctx.visible.map((r, i) => ({ r, i })).filter((x) => x.r.product.shippingCost === 0);
      if (free.length) return out('ask_shipping', `${free.map((x) => `La opción ${x.i + 1}`).join(' y ')} ${free.length > 1 ? 'informan' : 'informa'} despacho gratis. En las demás el costo depende de tu dirección o no está informado: revísalo antes de pagar.`);
      return out('ask_shipping', 'Ninguna opción informa despacho gratis. El costo de despacho no siempre está publicado: lo verás en la tienda al ingresar tu dirección.');
    }

    if (has(t, /\b(compara|comparar|comparalas|diferencia|diferencias)\b/)) {
      return out('compare', `Te muestro las opciones lado a lado. ${explainDifferences(ctx.visible, 3)}`, [{ type: 'compare', productIds: ctx.visible.slice(0, 3).map((r) => r.product.id) }]);
    }

    if (has(t, /\b(mas opciones|otras opciones|mostrar mas|muestrame mas|ver mas|otras alternativas|mas alternativas)\b/)) {
      return out('show_more', 'Te muestro más alternativas.', [{ type: 'show_more' }]);
    }

    if (has(t, /\b(lee|leeme|leer|dime) (las )?(opciones|alternativas|resultados)\b/)) {
      return out('read_options', ctx.visible.map(describe).join('. ') + '.', [{ type: 'read_options' }]);
    }

    const idx = ordinalIndex(t, ctx.visible.length);

    // Preguntas sobre una opción: "¿cuánto cuesta la segunda?", "¿la primera tiene botones físicos?"
    const asksFeature = has(t, /\b(tiene|trae|incluye|cuenta con|que capacidad|de cuant[oa]s|cuanto (pesa|mide)|es de)\b/);
    const asksPrice = has(t, /\b(cuanto (cuesta|vale|sale)|que precio|precio de)\b/);
    if (asksFeature || asksPrice) {
      const target = idx !== null && idx < ctx.visible.length ? ctx.visible[idx] : ctx.visible.find((r) => r.product.id === ctx.selectedId) ?? null;
      if (!target) return out('ask_feature', '¿Sobre qué opción me preguntas? Dime, por ejemplo, "¿la primera tiene botones físicos?".');
      if (asksPrice && !asksFeature) {
        const pr = target.product;
        return out('ask_feature', pr.price !== null ? `Según ${pr.merchant.name}, cuesta ${formatCLP(pr.price)}. El despacho podría sumarse al total.` : 'La tienda no informa el precio de esta opción. Debes confirmarlo en el comercio.');
      }
      const stop = ['tiene', 'trae', 'cuanto', 'cuenta', 'incluye', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'opcion', 'ultima'];
      const words = t.split(' ').filter((w) => w.length > 3 && !stop.includes(w));
      const lines = [...target.product.features, ...target.product.accessibilityFeatures];
      const hits = lines.filter((f) => words.some((w) => normalizeText(f).includes(w.replace(/s$/, ''))));
      if (hits.length) return out('ask_feature', `Según la tienda: ${hits.slice(0, 3).join('; ')}.`);
      return out('ask_feature', 'La tienda no informa ese dato para esta opción. Debes confirmarlo en el comercio antes de comprar.');
    }

    // Selección: "quiero la segunda", "la 2", "esa".

    const wantsBuy = has(t, /\b(comprar(la|lo)?|ayudame a comprar|como (la|lo) compro|quiero comprar(la|lo)|acompaname)\b/);
    if (idx !== null && idx < ctx.visible.length && (has(t, /\b(quiero|elijo|me quedo|esa|la|el|opcion|selecciona|prefiero)\b/) || wantsBuy)) {
      const chosen = ctx.visible[idx];
      if (wantsBuy) return out('buy_help', `Preparo la guía para comprar ${chosen.product.title} en ${chosen.product.merchant.name}.`, [{ type: 'select', productId: chosen.product.id }, { type: 'start_guide', productId: chosen.product.id }]);
      return out('select', `Elegiste la opción ${idx + 1}: ${chosen.product.title}, ${chosen.product.price !== null ? formatCLP(chosen.product.price) : 'precio no informado'}, en ${chosen.product.merchant.name}. ¿Quieres que te ayude a comprarla?`, [{ type: 'select', productId: chosen.product.id }], ['Ayúdame a comprarla', 'Ver otra opción'], { selectedId: chosen.product.id });
    }

    if (wantsBuy || has(t, /\b(ayudame a comprarla|ayudame a comprarlo|comprarla|comprarlo)\b/)) {
      if (!ctx.selectedId) return out('buy_help', '¿Cuál opción quieres comprar? Dime "la primera", "la segunda" o "la tercera".', [], ctx.visible.slice(0, 3).map((_, i) => `Quiero la ${['primera', 'segunda', 'tercera'][i]}`));
      const sel = ctx.visible.find((r) => r.product.id === ctx.selectedId);
      return out('buy_help', `Preparo la guía para comprar ${sel?.product.title ?? 'el producto'} en ${sel?.product.merchant.name ?? 'la tienda'}. Presiona "Comprar con ayuda de PAUSA" para comenzar.`, [{ type: 'start_guide', productId: ctx.selectedId }]);
    }

  }

  // 5) Ayuda y saludo.
  if (has(t, /^(hola|buenas|buenos dias|buenas tardes|buenas noches)$/)) return out('greeting', '¡Hola! ¿Qué necesitas comprar hoy? Por ejemplo: "una lavadora fácil de usar".');
  if (has(t, /\b(ayuda|que puedes hacer|como funciona|no se como|no entiendo)\b/) && !parseQuery(raw).productTerm.match(/[a-z]{5,}/)) {
    return out('help', 'Puedo buscar un producto en varias tiendas, compararlo y acompañarte mientras compras. Dime qué necesitas, por ejemplo: "un celular con letras grandes hasta 100 mil".', [], ['Necesito una lavadora', 'Busco un celular con letras grandes', '¿Cómo compro seguro?']);
  }
  if (has(t, /\b(compr(o|ar) seguro|estafa|fraude|seguridad)\b/)) {
    return out('security', 'Te muestro cómo comprar seguro y puedes revisar un mensaje sospechoso.', [{ type: 'risk', text: '' }]);
  }

  // 6) Búsqueda de producto.
  const q = parseQuery(raw);
  const meaningful = /[aeiou]/.test(q.productTerm) && !/^(m+|e+h*|a+h*|ok|si|no|ya|bueno|gracias)$/.test(q.productTerm);
  if (q.productTerm && q.productTerm.length >= 3 && /[a-z]{3,}/.test(q.productTerm) && meaningful) {
    const prefs = Object.fromEntries(Object.entries(q.preferences).filter(([, v]) => v)) as Partial<ParsedQuery['preferences']>;
    if (q.budgetMax === null && !q.preferences.cheap) {
      return out(
        'search',
        `${ctx.simpleLanguage ? 'Bien.' : `Buscaré ${q.productTerm}${q.preferences.easyToUse ? ' fácil de usar' : ''}.`} ¿Cuánto te gustaría gastar como máximo?`,
        [],
        BUDGET_QUICK_REPLIES,
        { awaitingBudget: true, pendingQuery: raw, pendingPreferences: prefs },
      );
    }
    return out('search', `Busco ${q.productTerm}${q.budgetMax ? ` hasta ${formatCLP(q.budgetMax)}` : ''} en diferentes tiendas.`, [{ type: 'search', query: raw, budgetMax: q.budgetMax, preferences: prefs }], [], { awaitingBudget: false, pendingQuery: null, budgetMax: q.budgetMax });
  }

  return out('unknown', 'No te entendí bien. ¿Qué producto buscas? Por ejemplo: "una lavadora hasta 300 mil".', [], ['Necesito una lavadora', 'Busco un hervidor', 'Necesito ayuda']);
}
