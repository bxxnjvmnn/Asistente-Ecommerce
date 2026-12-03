#!/usr/bin/env node
/**
 * Lista las menciones del nombre comercial que NO salen de shared/src/brand.ts.
 * Uso: npm run brand:audit            (nombre actual, leído de brand.ts)
 *      npm run brand:audit -- PAUSA   (otro nombre, por ejemplo el anterior después del cambio)
 * Solo lee archivos; no modifica nada. Ver docs/MARCA.md.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const brandSrc = readFileSync(join(root, 'shared/src/brand.ts'), 'utf8');
const name = process.argv[2] ?? brandSrc.match(/name:\s*'([^']+)'/)?.[1];
if (!name) throw new Error('No se encontró BRAND.name en shared/src/brand.ts');

const AREAS = [
  ['Interfaz (textos visibles)', ['frontend/src', 'frontend/index.html', 'frontend/public']],
  ['Asistente y reglas compartidas', ['shared/src']],
  ['Guías y mensajes del servidor', ['backend/src']],
  ['Pruebas', ['e2e', 'shared/tests', 'backend/tests']],
  ['Documentación', ['docs', 'README.md']],
];
const SKIP = /node_modules|dist|test-results|playwright-report|shared\/src\/brand\.ts$/;
const EXT = /\.(tsx?|mts|json|html|svg|md|css)$/;
const word = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
const isComment = (l) => /^\s*(\*|\/\/|\/\*)/.test(l);

function* walk(p) {
  const abs = join(root, p);
  let st;
  try { st = statSync(abs); } catch { return; }
  if (st.isFile()) { yield p; return; }
  for (const e of readdirSync(abs)) {
    const rel = join(p, e);
    if (!SKIP.test(rel)) yield* walk(rel);
  }
}

let total = 0;
for (const [area, paths] of AREAS) {
  const rows = [];
  for (const base of paths) for (const f of walk(base)) {
    if (!EXT.test(f) || SKIP.test(f)) continue;
    readFileSync(join(root, f), 'utf8').split('\n').forEach((l, i) => {
      if (word.test(l)) rows.push({ f, n: i + 1, l: l.trim().slice(0, 110), c: isComment(l) });
    });
  }
  const visible = rows.filter((r) => !r.c);
  total += visible.length;
  console.log(`\n## ${area}: ${visible.length} menciones en texto (${rows.length - visible.length} en comentarios)`);
  for (const r of visible) console.log(`  ${relative('.', r.f)}:${r.n}  ${r.l}`);
}
console.log(`\nTotal fuera de brand.ts: ${total} menciones de "${name}" (sin contar comentarios).`);
