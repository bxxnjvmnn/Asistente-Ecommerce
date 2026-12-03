/**
 * Prepara PAUSA para Vercel con su "Build Output API" (v3): escribe `.vercel/output`, que Vercel publica tal cual.
 *
 *   .vercel/output/static/              → la interfaz (frontend/dist)
 *   .vercel/output/functions/api.func/  → la API de Express empaquetada en un solo archivo (backend/src/vercel.ts)
 *   .vercel/output/config.json          → rutas: archivos estáticos, /api/* a la función y el resto a index.html
 *
 * Uso: npm run build:vercel (es el "Build Command" de vercel.json). No sube nada ni usa credenciales.
 * Las variables (DEMO_MODE, FIRECRAWL_API_KEY…) se configuran en Vercel, nunca en este archivo.
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const OUT = '.vercel/output';
const FN = `${OUT}/functions/api.func`;

rmSync(OUT, { recursive: true, force: true });

// 1) Interfaz
execSync('npm run build -w frontend', { stdio: 'inherit' });
cpSync('frontend/dist', `${OUT}/static`, { recursive: true });

// 2) API: un solo archivo CommonJS con todas sus dependencias (incluido @pausa/shared).
mkdirSync(FN, { recursive: true });
await build({
  entryPoints: ['backend/src/vercel.ts'],
  outfile: `${FN}/index.js`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  legalComments: 'none',
  logLevel: 'warning',
  // Vercel llama a la función exportada; se deja también como `default`.
  footer: { js: 'module.exports = Object.assign(module.exports.default, module.exports);' },
});
writeFileSync(`${FN}/package.json`, JSON.stringify({ type: 'commonjs' }));
writeFileSync(
  `${FN}/.vc-config.json`,
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.js',
      launcherType: 'Nodejs',
      // Express lee el cuerpo por su cuenta.
      shouldAddHelpers: false,
      // La búsqueda progresiva envía resultados a medida que llegan (NDJSON).
      supportsResponseStreaming: true,
      // Búsqueda ampliada: hasta 80 s (SEARCH_EXTENDED_DEADLINE_MS) más margen.
      maxDuration: 120,
    },
    null,
    2,
  ),
);

// 3) Rutas
const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };
writeFileSync(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
        { src: '/(.*)', headers: SECURITY_HEADERS, continue: true },
        { handle: 'filesystem' },
        { src: '/api/?(.*)', dest: '/api?__path=$1' },
        // Un archivo de la interfaz que no existe (p. ej. de una versión anterior) es un 404, no la página.
        { src: '/assets/.*', status: 404 },
        // La aplicación tiene sus propias rutas (/explorar, /comparar…): todas cargan index.html.
        { src: '/(.*)', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);

console.log(`Listo: ${OUT} (interfaz en static/, API en functions/api.func/).`);
