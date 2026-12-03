# DESPLIEGUE — Publicar PAUSA en Vercel para pruebas

> Preparado el 2026-12-03. Probado localmente: `npm run build:vercel` genera la salida y las 18 pruebas e2e pasan contra ella, con la API en Node 22. **Todavía no se ha desplegado en Vercel.** Lo que solo se confirma con el primer despliegue está en "Primera vez: qué revisar".

## Cómo está armado

`npm run build:vercel` (`scripts/build-vercel.mjs`) escribe `.vercel/output` con la [Build Output API v3](https://vercel.com/docs/build-output-api/v3) de Vercel:

| Parte | Qué contiene |
| --- | --- |
| `static/` | La interfaz (`frontend/dist`) |
| `functions/api.func/` | La API de Express en un solo archivo (`backend/src/vercel.ts`), Node 22, hasta 120 s por solicitud, con respuestas progresivas |
| `config.json` | Rutas: archivos estáticos; `/api/*` a la API; las rutas de la aplicación (`/explorar`, `/comparar`…) cargan `index.html` |

`vercel.json` le indica a Vercel que use ese comando (sin framework). La interfaz llama a `/api` en la misma dirección, así que no hace falta configurar otra URL ni CORS.

## Pasos (modo demostración, recomendado para empezar)

1. Entrar a <https://vercel.com> con la cuenta de GitHub del repositorio y elegir **Add New → Project**.
2. Importar `bxxnjvmnn/Asistente-Ecommerce`. Vercel pedirá permiso para leer el repositorio.
3. En la configuración del proyecto:
   - **Framework Preset:** Other.
   - **Root Directory:** la raíz del repositorio (`./`).
   - **Build Command, Output Directory e Install Command:** no cambiarlos (los define `vercel.json`).
4. **Environment Variables:**

   | Variable | Valor | Por qué |
   | --- | --- | --- |
   | `DEMO_MODE` | `true` | Productos y tiendas ficticios: no gasta créditos |
   | `TRUST_PROXY` | `1` | Los límites por minuto se cuentan por persona y no para todos a la vez |

   **No agregar `FIRECRAWL_API_KEY` todavía** (ver "Búsqueda real").
5. **Deploy.** Vercel construye la rama de producción (por defecto `main`). Para probar otra rama, se puede cambiar en **Settings → Git → Production Branch**, o abrir la vista previa que Vercel crea para cada rama subida.
6. Cada `git push` vuelve a desplegar automáticamente.

## Primera vez: qué revisar

- `https://<tu-proyecto>.vercel.app/api/health` debe responder `"demoMode": true` y `"firecrawlConfigured": false`.
- Abrir `/explorar` directamente (no solo desde el inicio): debe cargar la página, no un 404.
- Hacer una búsqueda: los productos deben aparecer de a poco (respuesta progresiva).
- Si el despliegue no publica la API (por ejemplo, `/api/health` muestra la página de la aplicación), Vercel no tomó `.vercel/output`: revisar en el registro de la compilación que se ejecutó `npm run build:vercel` y que el Framework Preset sea "Other".
- **Quién puede verla:** revisar **Settings → Deployment Protection**. La documentación de Vercel dice que "Standard Protection" protege las vistas previas, pero no es clara sobre la dirección principal de producción. Con `DEMO_MODE=true` no hay riesgo de gastar créditos aunque sea pública.

## Búsqueda real (más adelante)

Solo cuando se quiera probar con tiendas reales, y de preferencia con la protección activada (**Vercel Authentication**: solo entran personas con acceso al proyecto):

| Variable | Valor |
| --- | --- |
| `FIRECRAWL_API_KEY` | La clave, marcada como **Sensitive**. Nunca con el prefijo `VITE_` |
| `DEMO_MODE` | `false` |

Antes de activarla, tener en cuenta:

- Si la dirección es pública, **cualquier persona con el enlace gasta los créditos**. Hay un límite de 12 búsquedas reales por minuto por IP (`SEARCH_RATE_LIMIT_PER_MINUTE`), pero no reemplaza a la protección.
- El plan actual de Firecrawl permite alrededor de **una búsqueda con verificación por minuto** ([FIRECRAWL.md §6.7](FIRECRAWL.md#67-búsqueda-rápida-y-resultados-progresivos-2026-12-03)).
- En Vercel, la caché de 10 minutos, el registro de rendimiento por tienda y los límites por minuto viven en la memoria de cada instancia: se reinician cuando Vercel la recicla. Ampliar una búsqueda puede volver a pagar tiendas ya leídas.

## Límites

- El plan gratuito de Vercel (Hobby) es para uso no comercial y permite hasta 300 s por solicitud ([documentación](https://vercel.com/docs/functions/configuring-functions/duration)); PAUSA usa como máximo 120 s.
- La voz del navegador (lectura en voz alta y dictado) necesita HTTPS: Vercel lo entrega por defecto.
- Este despliegue es para **pruebas del equipo**, no un servicio público: no tiene revisión legal ni monitoreo.
