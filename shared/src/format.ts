const clp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

export const UNKNOWN_LABEL = 'No informado por la tienda';
export const CONFIRM_LABEL = 'Debes confirmar este dato en el comercio';

/** Formatea pesos chilenos. `null` nunca se muestra como $0. */
export function formatCLP(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return UNKNOWN_LABEL;
  return clp.format(Math.round(value));
}

/** Versión para leer en voz alta: "299 mil 990 pesos". */
export function speakCLP(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'precio no informado por la tienda';
  const v = Math.round(value);
  if (v >= 1_000_000) {
    const millions = Math.floor(v / 1_000_000);
    const rest = v % 1_000_000;
    const head = millions === 1 ? 'un millón' : `${millions} millones`;
    if (rest === 0) return `${head} de pesos`;
    return `${head} ${speakCLP(rest).replace(/ pesos$/, '')} pesos`;
  }
  if (v >= 1000) {
    const thousands = Math.floor(v / 1000);
    const rest = v % 1000;
    return rest === 0 ? `${thousands} mil pesos` : `${thousands} mil ${rest} pesos`;
  }
  return `${v} pesos`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'fecha desconocida';
  return d.toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatShipping(cost: number | null, homeDelivery: boolean | null): string {
  if (cost === 0) return 'Despacho gratis según la tienda';
  if (cost !== null) return `Despacho: ${formatCLP(cost)}`;
  if (homeDelivery === true) return 'Tiene despacho a domicilio (costo no informado)';
  if (homeDelivery === false) return 'Sin despacho a domicilio informado';
  return `Despacho: ${UNKNOWN_LABEL.toLowerCase()}`;
}
