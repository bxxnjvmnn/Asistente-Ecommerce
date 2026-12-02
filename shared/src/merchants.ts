/**
 * Registro de comercios chilenos conocidos. Sirve para:
 *  - identificar el comercio de un resultado a partir de su dominio,
 *  - priorizar fuentes en las búsquedas,
 *  - detectar dominios que imitan marcas (PAUSA Protect).
 *
 * Estar en esta lista NO significa que la extracción de datos funcione en ese sitio
 * ni que el comercio esté "certificado". Ver FIRECRAWL.md (fuentes probadas).
 */
export interface KnownMerchant {
  id: string;
  name: string;
  /** Dominios registrables oficiales (sin subdominio). */
  domains: string[];
  /** true si se sabe que publica productos de vendedores externos; null si no lo sabemos. */
  isMarketplace: boolean | null;
  /** Palabra que podría usarse para imitar la marca en un dominio falso. */
  brandToken: string;
}

export const KNOWN_MERCHANTS: KnownMerchant[] = [
  { id: 'falabella', name: 'Falabella', domains: ['falabella.com', 'falabella.cl'], isMarketplace: true, brandToken: 'falabella' },
  { id: 'ripley', name: 'Ripley', domains: ['ripley.cl', 'ripley.com'], isMarketplace: true, brandToken: 'ripley' },
  { id: 'paris', name: 'Paris', domains: ['paris.cl'], isMarketplace: true, brandToken: 'paris' },
  { id: 'lider', name: 'Lider', domains: ['lider.cl'], isMarketplace: null, brandToken: 'lider' },
  { id: 'sodimac', name: 'Sodimac', domains: ['sodimac.cl', 'sodimac.com'], isMarketplace: null, brandToken: 'sodimac' },
  { id: 'easy', name: 'Easy', domains: ['easy.cl'], isMarketplace: null, brandToken: 'easy' },
  { id: 'jumbo', name: 'Jumbo', domains: ['jumbo.cl'], isMarketplace: null, brandToken: 'jumbo' },
  { id: 'santaisabel', name: 'Santa Isabel', domains: ['santaisabel.cl'], isMarketplace: null, brandToken: 'santaisabel' },
  { id: 'unimarc', name: 'Unimarc', domains: ['unimarc.cl'], isMarketplace: null, brandToken: 'unimarc' },
  { id: 'tottus', name: 'Tottus', domains: ['tottus.cl'], isMarketplace: null, brandToken: 'tottus' },
  { id: 'pcfactory', name: 'PC Factory', domains: ['pcfactory.cl'], isMarketplace: null, brandToken: 'pcfactory' },
  { id: 'spdigital', name: 'SP Digital', domains: ['spdigital.cl'], isMarketplace: null, brandToken: 'spdigital' },
  { id: 'hites', name: 'Hites', domains: ['hites.com'], isMarketplace: null, brandToken: 'hites' },
  { id: 'lapolar', name: 'La Polar', domains: ['lapolar.cl'], isMarketplace: null, brandToken: 'lapolar' },
  { id: 'abcdin', name: 'abc', domains: ['abc.cl'], isMarketplace: null, brandToken: 'abcdin' },
  { id: 'mercadolibre', name: 'Mercado Libre', domains: ['mercadolibre.cl', 'mercadolibre.com'], isMarketplace: true, brandToken: 'mercadolibre' },
  { id: 'cruzverde', name: 'Cruz Verde', domains: ['cruzverde.cl'], isMarketplace: null, brandToken: 'cruzverde' },
  { id: 'salcobrand', name: 'Salcobrand', domains: ['salcobrand.cl'], isMarketplace: null, brandToken: 'salcobrand' },
  { id: 'ahumada', name: 'Farmacias Ahumada', domains: ['farmaciasahumada.cl'], isMarketplace: null, brandToken: 'ahumada' },
  { id: 'construmart', name: 'Construmart', domains: ['construmart.cl'], isMarketplace: null, brandToken: 'construmart' },
  { id: 'superzoo', name: 'Superzoo', domains: ['superzoo.cl'], isMarketplace: null, brandToken: 'superzoo' },
];

/** Marcas no comerciales que suelen ser suplantadas (bancos, correos). Solo para Protect. */
export const IMPERSONATION_TARGETS: { name: string; token: string; domains: string[] }[] = [
  { name: 'BancoEstado', token: 'bancoestado', domains: ['bancoestado.cl'] },
  { name: 'Banco de Chile', token: 'bancochile', domains: ['bancochile.cl'] },
  { name: 'Santander', token: 'santander', domains: ['santander.cl'] },
  { name: 'Correos de Chile', token: 'correos', domains: ['correos.cl'] },
  { name: 'Chilexpress', token: 'chilexpress', domains: ['chilexpress.cl'] },
  { name: 'Starken', token: 'starken', domains: ['starken.cl'] },
  { name: 'Webpay / Transbank', token: 'transbank', domains: ['transbank.cl', 'webpay.cl'] },
];

/**
 * Dominio registrable aproximado (sin lista pública de sufijos):
 * maneja .cl, .com, y sufijos de dos niveles comunes como .com.cl.
 */
export function registrableDomain(hostname: string): string {
  const host = hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const twoLevel = ['com.cl', 'gob.cl', 'co.uk', 'com.ar', 'com.br', 'com.mx'];
  const lastTwo = parts.slice(-2).join('.');
  if (twoLevel.includes(lastTwo)) return parts.slice(-3).join('.');
  return lastTwo;
}

export function findMerchantByHost(hostname: string): KnownMerchant | null {
  const reg = registrableDomain(hostname);
  return KNOWN_MERCHANTS.find((m) => m.domains.includes(reg)) ?? null;
}

export function findMerchantByUrl(url: string): KnownMerchant | null {
  try {
    return findMerchantByHost(new URL(url).hostname);
  } catch {
    return null;
  }
}

/** Nombre legible para un dominio desconocido: "tiendaejemplo.cl" → "tiendaejemplo.cl". */
export function merchantNameFromHost(hostname: string): string {
  return findMerchantByHost(hostname)?.name ?? registrableDomain(hostname);
}
