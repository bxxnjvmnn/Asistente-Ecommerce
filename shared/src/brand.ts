/**
 * Identidad visible del producto, en UN solo lugar.
 *
 * Para cambiar el nombre comercial: editar este archivo, los colores de `frontend/src/index.css`
 * (bloque @theme) y `frontend/public/favicon.svg`; luego `npm run brand:audit` lista los textos
 * que todavía mencionan el nombre anterior. Ver docs/MARCA.md.
 *
 * NO cambiar aquí nombres internos: herramientas (`searchProducts`…), endpoints (`/api/...`),
 * claves de almacenamiento (`pausa-preferences`), paquetes (`@pausa/shared`) ni tipos.
 */
export const BRAND = {
  /** Nombre comercial corto, el que se usa dentro de las frases ("PAUSA te acompaña"). */
  name: 'PAUSA',
  /** Sufijo del logotipo (se muestra con otro color). Vacío si la nueva marca no lo usa. */
  suffix: 'AI',
  /** Eslogan principal (logotipo, título del navegador). */
  tagline: 'Todas las tiendas. Una sola conversación.',
  /** Eslogan secundario (pie de página). */
  motto: 'Compra sin miedo. Compra sin barreras.',
  /** Descripción para metadatos y buscadores. */
  description: 'asistente universal de compras accesibles. Todas las tiendas. Una sola conversación.',
  /** Nombre de la guía flotante (título de la ventana Picture-in-Picture). */
  guideName: 'PAUSA Guía',
  /** Colores del logotipo y de la barra del navegador. Deben coincidir con @theme en index.css. */
  colors: {
    primary: '#163B50',
    secondary: '#0D766E',
    accent: '#5EEAD4',
  },
} as const;

/** "PAUSA AI" */
export const BRAND_FULL_NAME = BRAND.suffix ? `${BRAND.name} ${BRAND.suffix}` : BRAND.name;
/** Título del navegador. */
export const BRAND_PAGE_TITLE = `${BRAND_FULL_NAME} — ${BRAND.tagline}`;
