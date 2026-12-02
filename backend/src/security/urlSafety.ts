import { isIP } from 'node:net';

/**
 * Validación de URLs (defensa SSRF).
 *
 * El backend NO descarga URLs entregadas por el usuario: las páginas las obtiene Firecrawl
 * desde URLs que devolvió su propio buscador. Aun así, toda URL que pasamos a Firecrawl
 * o devolvemos al navegador se valida aquí:
 *  - solo http/https (se prioriza https),
 *  - sin credenciales embebidas,
 *  - sin IPs privadas, loopback, link-local, ni nombres internos,
 *  - sin puertos no estándar.
 */

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata', 'instance-data']);
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp', '.intranet'];

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0;
}

function inRange(ip: string, cidr: string): boolean {
  const [base, bitsStr] = cidr.split('/');
  const bits = Number(bitsStr);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const PRIVATE_V4 = [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
  '192.0.0.0/24', '192.0.2.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24',
  '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
];

export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return PRIVATE_V4.some((r) => inRange(ip, r));
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (/^fe[89ab]/.test(lower)) return true; // link-local
    if (lower.startsWith('ff')) return true; // multicast
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  return false;
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

export function checkPublicHttpUrl(raw: string, opts: { requireHttps?: boolean } = {}): UrlCheck {
  if (typeof raw !== 'string' || raw.length > 2048) return { ok: false, reason: 'URL demasiado larga o inválida' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'URL inválida' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: 'Protocolo no permitido' };
  if (opts.requireHttps && url.protocol !== 'https:') return { ok: false, reason: 'Se requiere HTTPS' };
  if (url.username || url.password) return { ok: false, reason: 'La URL contiene credenciales' };
  if (url.port && !['80', '443'].includes(url.port)) return { ok: false, reason: 'Puerto no permitido' };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, reason: 'Destino interno no permitido' };
  }
  if (isIP(host)) {
    return isPrivateIp(host) ? { ok: false, reason: 'Dirección privada no permitida' } : { ok: false, reason: 'Se requiere un nombre de dominio' };
  }
  if (!host.includes('.')) return { ok: false, reason: 'Dominio inválido' };
  // Números "disfrazados" (decimal/hex/octal) que algunos resolutores interpretan como IP.
  if (/^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+))*$/i.test(host)) return { ok: false, reason: 'Dirección numérica no permitida' };
  return { ok: true, url };
}

/** Devuelve la URL saneada (sin fragmento) o null si no es segura. */
export function safeUrlOrNull(raw: string | null | undefined, opts: { requireHttps?: boolean } = {}): string | null {
  if (!raw) return null;
  const r = checkPublicHttpUrl(raw.trim(), opts);
  if (!r.ok) return null;
  r.url.hash = '';
  return r.url.toString();
}
