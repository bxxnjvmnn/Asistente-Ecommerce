import { findMerchantByHost, registrableDomain } from '../merchants';
import type { ProductResult } from '../schemas/product';
import { analyzeUrl } from './analyze';

/**
 * Revisión del destino ANTES de abrir una tienda.
 * Comprueba que el enlace lleve al dominio oficial del comercio indicado.
 * No certifica al comercio ni al vendedor: solo detecta discordancias verificables.
 */
export interface DestinationCheck {
  /** ok: dominio oficial del comercio · warn: revisar antes de abrir · block: no se ofrece abrir. */
  level: 'ok' | 'warn' | 'block';
  /** Dominio que debe verse en la barra de direcciones (ej. "falabella.com"). */
  domain: string | null;
  /** Hallazgos concretos, en lenguaje sencillo. */
  findings: string[];
  /** Recomendaciones básicas antes de comprar (siempre las mismas: no dependen del comercio). */
  tips: string[];
}

export const SAFE_SHOPPING_TIPS = [
  'Revisa que la barra de direcciones muestre el dominio de la tienda y nada más antes de él.',
  'Paga solo en la página de pago de la tienda. No transfieras a cuentas personales.',
  'PAUSA nunca te pedirá contraseñas, claves, PIN ni códigos SMS. Nadie de una tienda debería pedírtelos por mensaje.',
  'Si una oferta te apura ("solo por hoy", "últimas unidades"), tómate una pausa: puedes volver después.',
];

export function checkDestination(product: Pick<ProductResult, 'productUrl' | 'merchant' | 'sourceType'>): DestinationCheck {
  const tips = SAFE_SHOPPING_TIPS;
  if (!product.productUrl) return { level: 'block', domain: null, findings: ['La tienda no entregó un enlace válido para este producto.'], tips };
  let url: URL;
  try {
    url = new URL(product.productUrl);
  } catch {
    return { level: 'block', domain: null, findings: ['El enlace del producto no es válido.'], tips };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { level: 'block', domain: null, findings: ['El enlace no es una página web.'], tips };
  if (url.username || url.password) return { level: 'block', domain: null, findings: ['El enlace esconde datos antes del dominio, una técnica usada para engañar.'], tips };

  // VITRINA+ (tienda de práctica): vive dentro de PAUSA.
  if (product.sourceType === 'demo') return { level: 'ok', domain: url.host, findings: ['Tienda de práctica de PAUSA: productos y pagos ficticios.'], tips };

  const domain = registrableDomain(url.hostname);
  const findings: string[] = [];
  let level: DestinationCheck['level'] = 'ok';
  if (url.protocol !== 'https:') {
    level = 'warn';
    findings.push('La página no usa conexión segura (https). No ingreses datos personales ni de pago.');
  }
  const known = findMerchantByHost(url.hostname);
  if (known) {
    if (known.id !== product.merchant.id) {
      level = 'warn';
      findings.push(`El enlace lleva a ${known.name} (${domain}), no a ${product.merchant.name}. Revisa que sea la tienda que elegiste.`);
    } else findings.push(`El enlace lleva al dominio oficial de ${known.name}: ${domain}.`);
  } else {
    level = 'warn';
    findings.push(`PAUSA no tiene registrado este comercio (${domain}). Eso no significa que sea un fraude: revisa sus datos de contacto y opiniones antes de pagar.`);
  }
  for (const s of analyzeUrl(product.productUrl)) {
    if (s.severity >= 2) {
      level = s.severity >= 3 && !known ? 'block' : level === 'ok' ? 'warn' : level;
      findings.push(`${s.label}: ${s.explanation}`);
    }
  }
  return { level, domain, findings, tips };
}
