/**
 * Prueba manual con Firecrawl REAL. Consume créditos (≈ 2 por búsqueda + 1 por página extraída; hasta 5 páginas).
 * Uso: npm run smoke:firecrawl -w backend -- "lavadora fácil de usar"
 */
import { loadConfig } from '../src/config';
import { FirecrawlClient } from '../src/services/firecrawl/client';
import { FirecrawlProvider } from '../src/services/firecrawl/firecrawlProvider';

const config = loadConfig();
if (!config.firecrawlApiKey) {
  console.error('Falta FIRECRAWL_API_KEY en backend/.env. No se ejecutó ninguna solicitud.');
  process.exit(1);
}
const query = process.argv.slice(2).join(' ') || 'lavadora 8 kg';
const client = new FirecrawlClient({ apiKey: config.firecrawlApiKey, timeoutMs: config.firecrawlTimeoutMs, maxRetries: config.firecrawlMaxRetries, baseUrl: config.firecrawlBaseUrl });
const provider = new FirecrawlProvider(client, { searchLimit: config.searchLimit, scrapeLimit: config.scrapeLimit, scrapeConcurrency: config.scrapeConcurrency, useProductFormat: config.useProductFormat });

const started = Date.now();
const result = await provider.search(
  { query },
  { emit: { status: (_s, m) => console.log(`· ${m}`), product: (p) =>
      console.log(
        `  + ${p.merchant.name}: ${p.title} — ${p.price ?? 'sin precio'}${p.originalPrice ? ` (antes ${p.originalPrice})` : ''}${p.priceConditions.length ? ` [condición: ${p.priceConditions.map((c) => c.price ?? '?').join(', ')}]` : ''}${p.seller.name ? ` · vende ${p.seller.name}` : ''}\n      ${p.productUrl}`,
      ) } },
);
console.log(`\nConsulta enviada: ${result.builtQuery}`);
console.log(`Productos válidos: ${result.products.length} · incompleta: ${result.incomplete} · ${Date.now() - started} ms`);
for (const s of result.sources) console.log(`  [${s.status}] ${s.merchantName} ${s.url}${s.reason ? ` — ${s.reason}` : ''}`);
for (const w of result.warnings) console.log(`  ! ${w.message}`);
