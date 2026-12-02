import { IMPERSONATION_TARGETS, KNOWN_MERCHANTS, registrableDomain } from '../merchants';
import { RISK_LEVEL_LABELS, type RiskAnalysis, type RiskLevel, type RiskSignal } from '../schemas/protect';
import { levenshtein, normalizeText } from '../text';

/**
 * PAUSA Protect: motor de reglas para señales de riesgo.
 * - Es preventivo: NO certifica comercios ni entrega probabilidades de fraude.
 * - Un comercio desconocido no es fraudulento por ser desconocido.
 * - Un precio bajo no es, por sí solo, prueba de fraude.
 * - HTTPS no es prueba de legitimidad.
 */

interface TextRule {
  id: string;
  label: string;
  explanation: string;
  severity: 1 | 2 | 3 | 4;
  patterns: RegExp[];
}

const TEXT_RULES: TextRule[] = [
  {
    id: 'off_platform_payment',
    label: 'Pago fuera de la tienda',
    explanation: 'Pagar fuera del sistema oficial de la tienda podría dejarte sin la protección de tu compra.',
    severity: 3,
    patterns: [
      /\btransfi[eé]r[ea]me\b/, /\btransfiere(me)? directo/, /\btransferencia directa\b/, /\bsi me transfieres\b/,
      /\b(pag(a|ue|o)|deposit(a|o|ar)|transfer(ir|encia))\b.{0,40}\b(por fuera|fuera de (la )?(plataforma|pagina|app|tienda)|directo|directamente)\b/,
      /\bdeposito (directo|a mi cuenta)\b/, /\bpago por fuera\b/, /\bsin pasar por (la )?(plataforma|pagina|tienda)\b/,
    ],
  },
  {
    id: 'personal_account',
    label: 'Transferencia a una cuenta personal',
    explanation: 'Las tiendas formales no piden transferir a cuentas personales (por ejemplo, una CuentaRUT a nombre de una persona).',
    severity: 3,
    patterns: [/\bcuenta ?rut\b/, /\bmi cuenta (personal|bancaria|corriente|vista)\b/, /\ba nombre de (mi|un|una)\b/, /\ba mi cuenta\b/, /\bte (paso|doy|envio) (mis|los) datos (de transferencia|bancarios)\b/],
  },
  {
    id: 'bank_credentials',
    label: 'Solicitud de claves bancarias',
    explanation: 'Ningún banco ni tienda legítima te pedirá tu clave, PIN o tarjeta de coordenadas por mensaje.',
    severity: 4,
    patterns: [/\b(clave|contrasena|password|pin)\b.{0,30}\b(banco|bancaria|internet|tarjeta|cuenta)\b/, /\b(dame|envia(me)?|dime|indica(me)?|necesito|ingresa) (tu|su|la) (clave|contrasena|password|pin)\b/, /\btarjeta de coordenadas\b/, /\bcoordenadas\b/, /\bdigipass\b/],
  },
  {
    id: 'auth_code',
    label: 'Solicitud de códigos de verificación',
    explanation: 'Los códigos que llegan por SMS, correo o app sirven para autorizar operaciones. Compartirlos permite que otra persona actúe en tu nombre.',
    severity: 4,
    patterns: [/\bcodigo\b.{0,30}\b(sms|verificacion|seguridad|te llego|te llegara|que te enviamos|dinamico|de acceso|validacion)\b/, /\b(dame|envia(me)?|dime|indica(me)?|reenvia(me)?|comparte(me)?) (el|ese|tu|su) codigo\b/, /\botp\b/, /\bclave dinamica\b/, /\bsuperclave\b/],
  },
  {
    id: 'card_data',
    label: 'Solicitud de datos completos de tarjeta',
    explanation: 'No compartas el número completo de tu tarjeta, su fecha de vencimiento ni el código de seguridad fuera del pago oficial.',
    severity: 4,
    patterns: [/\b(numero|datos) (completo(s)? )?de (tu|la|su) tarjeta\b/, /\bcvv\b/, /\bcvc\b/, /\bcodigo de (atras|seguridad) de (la|tu) tarjeta\b/, /\bfecha de vencimiento\b/],
  },
  {
    id: 'urgency',
    label: 'Urgencia injustificada',
    explanation: 'Apurar a una persona es una técnica común para que no se detenga a revisar.',
    severity: 2,
    patterns: [/\burgente\b/, /\bsolo por hoy\b/, /\bultimas? (horas?|unidades|oportunidad)\b/, /\bahora mismo\b/, /\binmediatamente\b/, /\ben (los proximos )?\d+ minutos\b/, /\bexpira (hoy|en)\b/, /\bantes de que se acabe\b/],
  },
  {
    id: 'pressure',
    label: 'Presión o amenaza',
    explanation: 'Las amenazas de bloqueo o pérdida buscan asustarte para que actúes sin pensar.',
    severity: 2,
    patterns: [/\b(sera|seran|quedara) (bloquead|suspendid|cancelad|anulad)/, /\b(tu|su) cuenta (esta|fue|sera) (bloquead|suspendid)/, /\bperderas\b/, /\bno le (digas|cuentes) a nadie\b/, /\bconfidencial\b/, /\bsi no (pagas|transfieres|confirmas)\b/],
  },
  {
    id: 'suspicious_promo',
    label: 'Promoción poco habitual',
    explanation: 'Premios inesperados o descuentos extremos pueden ser un gancho. No siempre es fraude, pero conviene confirmarlo en el canal oficial.',
    severity: 2,
    patterns: [/\b(ganaste|ganador|has sido seleccionad|premio|sorteo)\b/, /\b(9\d|[7-8]\d)\s?% (de )?(descuento|dcto|off)\b/, /\bregalo (gratis|para ti)\b/, /\bpaga (solo|solamente) el (envio|despacho)\b/],
  },
  {
    id: 'move_channel',
    label: 'Te piden cambiar de canal',
    explanation: 'Si te piden seguir la conversación por WhatsApp, Telegram o correo personal, pierdes el registro y la protección de la tienda.',
    severity: 2,
    patterns: [/\b(escribeme|hablame|contactame|sigamos|conversemos)\b.{0,25}\b(whatsapp|wsp|telegram|correo|interno|privado|por fuera)\b/, /\bmi (whatsapp|wsp|numero personal)\b/],
  },
  {
    id: 'remote_access',
    label: 'Solicitud de acceso remoto',
    explanation: 'Instalar aplicaciones de control remoto permite que otra persona vea y use tu dispositivo.',
    severity: 4,
    patterns: [/\b(anydesk|teamviewer|quick ?support|acceso remoto)\b/],
  },
];

const URL_IN_TEXT = /\b((?:https?:\/\/|www\.)[^\s<>"']+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:cl|com|net|org|xyz|top|click|shop|online|site|info|link|ly)(?:\/[^\s<>"']*)?)/gi;

const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'is.gd', 'ow.ly', 'rebrand.ly', 'shorturl.at', 'acortar.link', 'goo.su'];
const UNUSUAL_TLDS = ['xyz', 'top', 'click', 'online', 'site', 'info', 'link', 'live', 'store', 'shop', 'buzz', 'icu', 'rest'];

function deLeet(s: string): string {
  return s.replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

function levelFromSignals(signals: RiskSignal[]): RiskLevel {
  const max = signals.reduce((m, s) => Math.max(m, s.severity), 0);
  if (max >= 4) return 'dangerous';
  if (max === 3) return 'relevant_risk';
  const twos = signals.filter((s) => s.severity === 2).length;
  if (twos >= 2) return 'relevant_risk';
  if (max >= 1) return 'caution';
  return 'none_detected';
}

const RECOMMENDATIONS: Record<RiskLevel, string> = {
  none_detected: 'No vemos señales claras, pero igual revisa: paga solo dentro del sitio oficial y nunca compartas claves ni códigos.',
  caution: 'Tómate un momento. Confirma la información directamente en el sitio o canal oficial del comercio antes de continuar.',
  relevant_risk: 'Te recomendamos no continuar por este medio. Usa solo el sistema de pago oficial de la tienda y, si tienes dudas, contacta al comercio por su canal oficial.',
  dangerous: 'No compartas esta información ni realices el pago. Ningún comercio legítimo la necesita. Si ya la compartiste, llama de inmediato a tu banco por su número oficial.',
};

export function analyzeUrl(raw: string): RiskSignal[] {
  const signals: RiskSignal[] = [];
  const input = raw.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`);
  } catch {
    return [{ id: 'invalid_url', label: 'Enlace no válido', explanation: 'No pudimos interpretar este enlace. No lo abras si no sabes de dónde viene.', evidence: 'observed', severity: 1, matchedText: input.slice(0, 120) }];
  }
  const shown = input.slice(0, 120);

  if (!['http:', 'https:'].includes(url.protocol)) {
    signals.push({ id: 'bad_protocol', label: 'Tipo de enlace peligroso', explanation: 'Este enlace no es una página web normal y podría ejecutar acciones en tu dispositivo.', evidence: 'observed', severity: 4, matchedText: url.protocol });
    return signals;
  }
  if (url.protocol === 'http:') {
    signals.push({ id: 'no_https', label: 'Conexión sin cifrar', explanation: 'El enlace usa "http" sin "s". No ingreses datos personales ni de pago en páginas así. Ojo: tener "https" tampoco garantiza que un sitio sea legítimo.', evidence: 'observed', severity: 1, matchedText: 'http://' });
  }
  if (url.username || url.password || input.includes('@')) {
    signals.push({ id: 'userinfo_trick', label: 'Enlace con "@" engañoso', explanation: 'Un "@" en un enlace puede ocultar el verdadero destino. Lo que va después del "@" es el sitio real.', evidence: 'observed', severity: 3, matchedText: shown });
  }
  const host = url.hostname.toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) {
    signals.push({ id: 'ip_host', label: 'Dirección numérica', explanation: 'Las tiendas usan nombres de dominio, no direcciones numéricas.', evidence: 'observed', severity: 2, matchedText: host });
  }
  if (host.includes('xn--')) {
    signals.push({ id: 'punycode', label: 'Caracteres especiales en el dominio', explanation: 'El dominio usa caracteres que pueden parecer letras normales pero no lo son.', evidence: 'observed', severity: 2, matchedText: host });
  }
  if (SHORTENERS.includes(host.replace(/^www\./, ''))) {
    signals.push({ id: 'shortener', label: 'Enlace acortado', explanation: 'Un enlace acortado oculta el destino real. Busca la tienda tú mismo en lugar de abrirlo.', evidence: 'observed', severity: 2, matchedText: host });
  }
  const reg = registrableDomain(host);
  const tld = reg.split('.').pop() ?? '';
  const isOfficial = [...KNOWN_MERCHANTS.flatMap((m) => m.domains), ...IMPERSONATION_TARGETS.flatMap((t) => t.domains)].includes(reg);

  if (!isOfficial) {
    const flatHost = deLeet(host.replace(/[^a-z0-9.]/g, ''));
    const hostLabels = flatHost.split('.').flatMap((l) => [l, ...l.split('-')]);
    const brands = [
      ...KNOWN_MERCHANTS.map((m) => ({ name: m.name, token: m.brandToken, domain: m.domains[0] })),
      ...IMPERSONATION_TARGETS.map((t) => ({ name: t.name, token: t.token, domain: t.domains[0] })),
    ];
    for (const b of brands) {
      if (b.token.length < 5) continue; // "easy", "paris": demasiado comunes para comparar por inclusión
      // Inclusión simple solo para marcas largas (evita "liderazgo.cl" → Lider).
      const contains = (b.token.length >= 7 && flatHost.replace(/[.-]/g, '').includes(b.token)) || hostLabels.includes(b.token);
      const similar = hostLabels.some((l) => l.length >= 5 && l !== b.token && Math.abs(l.length - b.token.length) <= 2 && levenshtein(l, b.token) <= (b.token.length >= 8 ? 2 : 1));
      if (contains || similar) {
        signals.push({
          id: 'lookalike_domain',
          label: `El dominio podría imitar a ${b.name}`,
          explanation: `El enlace usa un nombre parecido a "${b.name}", pero no es su dominio oficial (${b.domain}). Escribe tú mismo la dirección oficial en el navegador.`,
          evidence: 'observed',
          severity: 3,
          matchedText: host,
        });
        break;
      }
    }
    if (UNUSUAL_TLDS.includes(tld)) {
      signals.push({ id: 'unusual_tld', label: 'Terminación de dominio poco común', explanation: `La terminación ".${tld}" es menos habitual en tiendas chilenas. No es prueba de fraude, pero conviene revisar con más cuidado.`, evidence: 'unverified', severity: 1, matchedText: `.${tld}` });
    }
  }
  return signals;
}

export function analyzeText(raw: string): RiskSignal[] {
  const t = normalizeText(raw);
  const signals: RiskSignal[] = [];
  for (const rule of TEXT_RULES) {
    for (const p of rule.patterns) {
      const m = t.match(p);
      if (m) {
        signals.push({ id: rule.id, label: rule.label, explanation: rule.explanation, evidence: 'observed', severity: rule.severity, matchedText: m[0].slice(0, 120) });
        break;
      }
    }
  }
  const urls = raw.match(URL_IN_TEXT) ?? [];
  for (const u of urls.slice(0, 5)) {
    for (const s of analyzeUrl(u)) {
      if (!signals.some((x) => x.id === s.id && x.matchedText === s.matchedText)) signals.push(s);
    }
  }
  return signals;
}

export function analyzeRisk(input: { text?: string; url?: string }): RiskAnalysis {
  const signals: RiskSignal[] = [];
  const contexts: string[] = [];
  if (input.text?.trim()) {
    signals.push(...analyzeText(input.text));
    contexts.push('mensaje proporcionado por ti');
  }
  if (input.url?.trim()) {
    for (const s of analyzeUrl(input.url)) if (!signals.some((x) => x.id === s.id)) signals.push(s);
    contexts.push('enlace proporcionado por ti');
  }
  signals.sort((a, b) => b.severity - a.severity);
  const level = levelFromSignals(signals);

  let knownNote = '';
  if (input.url) {
    try {
      const u = new URL(/^[a-z]+:/i.test(input.url) ? input.url : `https://${input.url}`);
      const reg = registrableDomain(u.hostname);
      const merchant = KNOWN_MERCHANTS.find((m) => m.domains.includes(reg));
      knownNote = merchant
        ? ` El dominio coincide con el de ${merchant.name}; aun así, en sus marketplaces pueden vender terceros.`
        : ' No tenemos información de este comercio. Que sea desconocido no significa que sea fraudulento.';
    } catch {
      /* enlace inválido: ya reportado como señal */
    }
  }

  const summary =
    level === 'none_detected'
      ? 'No encontramos señales claras de riesgo en lo que nos mostraste.'
      : level === 'dangerous'
        ? `Ten mucho cuidado. ${signals[0].explanation}`
        : `Ten cuidado. ${signals[0].explanation}`;

  return {
    level,
    levelLabel: RISK_LEVEL_LABELS[level],
    signals,
    summary,
    recommendation: RECOMMENDATIONS[level],
    context: `Analizamos: ${contexts.join(' y ') || 'nada'}. Revisión automática mediante reglas.${knownNote}`,
    uncertainty:
      'Este análisis usa reglas simples y puede equivocarse en ambos sentidos. No es una certificación del comercio ni del vendedor. Ante la duda, contacta a la tienda por su canal oficial.',
  };
}
