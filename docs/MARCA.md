# MARCA — Cómo cambiar el nombre comercial

> Para el equipo. Escrito el 2026-12-02. **El nombre todavía no cambia.** Este documento prepara el cambio para cuando la nueva identidad esté decidida.

## 1. Qué ya está centralizado

`shared/src/brand.ts` (objeto `BRAND`) es la única fuente de:

| Elemento | Campo | Dónde se usa |
| --- | --- | --- |
| Nombre comercial | `name` | Logotipo, pie de página, modo asistido, etiquetas para lectores de pantalla ("PAUSA está diciendo"), saludo de voz de prueba, reglas del agente de voz |
| Sufijo del logotipo | `suffix` ("AI") | Logotipo y nombre completo. Dejar vacío si la nueva marca no lo usa |
| Eslogan | `tagline` | Logotipo y título del navegador |
| Eslogan secundario | `motto` | Pie de página |
| Descripción | `description` | Metadato `description` |
| Nombre de la guía | `guideName` | Título de la ventana flotante (Document PiP) y encabezado de la guía |
| Colores del logotipo y del navegador | `colors` | Logotipo (SVG) y `theme-color` |

El **título del navegador** y los **metadatos** de `frontend/index.html` se completan al compilar desde `BRAND`. Lo hace un pequeño complemento de Vite (`brandHtml` en `frontend/vite.config.ts`) que reemplaza `%BRAND_…%`.

## 2. Qué hay que cambiar a mano (no se pudo centralizar razonablemente)

| Elemento | Archivo | Motivo |
| --- | --- | --- |
| Paleta de la interfaz | `frontend/src/index.css`, bloque `@theme` (`--color-petrol`, `--color-teal-dark`…) | Tailwind lee los colores desde CSS. Mantener `BRAND.colors` igual a estos valores. **Volver a correr axe** (`npm run test:e2e`) para comprobar el contraste. |
| Ícono de la pestaña | `frontend/public/favicon.svg` | Archivo estático |
| Forma del logotipo | `frontend/src/components/Logo.tsx` (`LogoMark`) | El dibujo (escudo + pausa) es propio de la marca actual |
| Textos de la interfaz que mencionan el nombre dentro de una frase | Ver `npm run brand:audit` | Son frases completas. Conviene revisarlas una por una: con otro nombre puede cambiar el género o la frase ("PAUSA te acompaña" → "Ana te acompaña") |
| Guías de compra | `backend/src/guides/data/*.json` | Son datos revisados por comercio; cambiar el texto, no la estructura |
| Nombres de módulos en la documentación ("PAUSA Search", "PAUSA Protect"…) | `docs/`, `README.md` | Decisión de comunicación |
| Prompt del agente de voz | Panel de ElevenLabs (ver [ELEVENLABS.md](ELEVENLABS.md)) | Lo configura el equipo fuera del código. Las reglas `ASSISTANT_DATA_RULES` ya usan `BRAND.name` |
| Textos de las pruebas | `e2e/`, `*/tests/` | Algunas pruebas buscan textos visibles ("Comprar con ayuda de PAUSA"): actualizarlas junto con el texto |

## 3. Lo que NO se debe renombrar

Cambiarlos no aporta nada visible y puede romper datos guardados o integraciones:

- Paquetes `@pausa/shared`, `@pausa/backend`, `@pausa/frontend` y el nombre `pausa-ai` del repositorio npm.
- Claves de almacenamiento del navegador: `pausa-preferences`, `pausa-compare`, `pausa-guide`, `pausa-search`. Renombrarlas borraría las preferencias guardadas.
- El canal `BroadcastChannel` `pausa-guia`.
- Las 18 herramientas (`searchProducts`, `confirmPrice`…), sus parámetros y respuestas, ni los archivos `pausaTools.ts` / `usePausaTools()`.
- Endpoints `/api/...`, esquemas Zod y tipos.
- Variables de entorno.

## 4. Pasos para el cambio

1. Crear la rama `feature/marca` desde `develop`.
2. Editar `shared/src/brand.ts`.
3. Editar la paleta en `index.css`, `favicon.svg` y, si cambia el dibujo, `LogoMark`.
4. `npm run brand:audit -- PAUSA` lista cada mención restante del nombre anterior, por área (interfaz, asistente, guías, pruebas, documentación), con archivo y línea. Revisar y reemplazar frase por frase.
5. `npm test`, `npm run test:e2e` (incluye axe: contraste de la nueva paleta), `npm run typecheck`, `npm run build`.
6. Revisión visual en escritorio y celular, con alto contraste y texto muy grande.

Al 2026-12-02, `npm run brand:audit` cuenta 57 menciones en textos de la interfaz, 11 en el asistente y las reglas compartidas, 16 en las guías del servidor, 17 en pruebas y 151 en la documentación (sin contar comentarios de código).
