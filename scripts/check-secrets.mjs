// Verifica que no haya claves en archivos versionados ni en el código del frontend.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
const problems = [];
for (const f of files) {
  if (/(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example')) problems.push(`${f}: archivo .env versionado`);
  if (/\.(png|jpg|ico|woff2?|lock)$/.test(f) || f === 'package-lock.json') continue;
  const text = readFileSync(f, 'utf8');
  if (/fc-[a-z0-9]{20,}/i.test(text) && !f.includes('tests/')) problems.push(`${f}: posible clave de Firecrawl`);
  if (f.startsWith('frontend/') && /FIRECRAWL_API_KEY|VITE_FIRECRAWL/.test(text)) problems.push(`${f}: referencia a la clave en el frontend`);
}
if (problems.length) {
  console.error('Problemas encontrados:\n' + problems.join('\n'));
  process.exit(1);
}
console.log(`OK: ${files.length} archivos revisados, sin credenciales expuestas.`);
