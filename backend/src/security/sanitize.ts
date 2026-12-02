/**
 * Todo lo que proviene de sitios externos es DATO NO CONFIABLE.
 * - Se convierte a texto plano (nunca HTML que el frontend inserte como HTML).
 * - Se recorta en longitud.
 * - Nunca se interpreta como instrucción: PAUSA no usa un LLM sobre este contenido,
 *   y el motor de reglas solo busca patrones de datos (precio, vendedor, despacho).
 */
export function toPlainText(input: unknown, maxLength = 500): string | null {
  if (typeof input !== 'string') return null;
  const text = input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g, ' ') // imágenes markdown
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1') // enlaces markdown → texto
    .replace(/[*_`#>]+/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

export function firstString(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && typeof v[0] === 'string') return v[0];
  return null;
}
