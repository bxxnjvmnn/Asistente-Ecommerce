import { createApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const app = createApp(config);

app.listen(config.port, '127.0.0.1', () => {
  const mode = config.demoMode ? 'DEMOSTRACIÓN (productos ficticios)' : 'Firecrawl (búsqueda real)';
  console.log(`[pausa] API en http://127.0.0.1:${config.port}/api — modo: ${mode}`);
  console.log(`[pausa] Firecrawl configurado: ${config.firecrawlApiKey ? 'sí' : 'no'} · CORS: ${config.frontendUrl}`);
});
