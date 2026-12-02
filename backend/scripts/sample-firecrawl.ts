/**
 * Muestra real con Firecrawl para verificación manual. Consume créditos (≈ 7 por consulta nueva).
 * Guarda los productos y las fuentes en un JSON para revisarlos contra la ficha de cada tienda.
 *
 * Uso: npm run sample:firecrawl -w backend -- salida.json "consulta 1" "consulta 2"
 */
import { writeFileSync } from 'node:fs';
import { loadConfig } from '../src/config';
import { FirecrawlClient } from '../src/services/firecrawl/client';
import { FirecrawlProvider } from '../src/services/firecrawl/firecrawlProvider';

const config = loadConfig();
if (!config.firecrawlApiKey) {
  console.error('Falta FIRECRAWL_API_KEY en backend/.env. No se ejecutó ninguna solicitud.');
  process.exit(1);
}
const [out, ...queries] = process.argv.slice(2);
if (!out || queries.length === 0) {
  console.error('Uso: sample-firecrawl.ts salida.json "consulta" ["consulta" ...]');
  process.exit(1);
}

const client = new FirecrawlClient({ apiKey: config.firecrawlApiKey, timeoutMs: config.firecrawlTimeoutMs, maxRetries: config.firecrawlMaxRetries, baseUrl: config.firecrawlBaseUrl });
const provider = new FirecrawlProvider(client, { searchLimit: config.searchLimit, scrapeLimit: config.scrapeLimit, scrapeConcurrency: config.scrapeConcurrency, useProductFormat: config.useProductFormat });

const runs = [];
for (const query of queries) {
  const started = Date.now();
  let firstProductMs: number | null = null;
  try {
    const result = await provider.search(
      { query },
      { emit: { status: (_s, m) => console.log(`[${query}] · ${m}`), product: () => { firstProductMs ??= Date.now() - started; } } },
    );
    const durationMs = Date.now() - started;
    console.log(`[${query}] ${result.products.length} productos en ${durationMs} ms (primero a los ${firstProductMs} ms)`);
    runs.push({ query, builtQuery: result.builtQuery, durationMs, firstProductMs, incomplete: result.incomplete, sources: result.sources, warnings: result.warnings, products: result.products });
  } catch (err) {
    const detail = err && typeof err === 'object' && 'detail' in err ? ` (${String(err.detail)})` : '';
    console.log(`[${query}] error: ${err instanceof Error ? err.message : String(err)}${detail}`);
    runs.push({ query, error: err instanceof Error ? err.message : String(err) });
  }
}
writeFileSync(out, JSON.stringify(runs, null, 2));
console.log(`Guardado en ${out}`);
