/**
 * Prueba REAL de PAUSA Guía (Document Picture-in-Picture) en Google Chrome de escritorio, con ventana visible.
 * No es parte de `npm run test:e2e` (necesita pantalla). Requiere `npm run dev` en modo demostración.
 * Uso: npm run check:pip -- <carpeta-para-capturas>
 */
import { chromium } from '@playwright/test';
const OUT = process.argv[2] ?? '.';
const headless = false;
const b = await chromium.launch({ channel: 'chrome', headless });
const ctx = await b.newContext({ viewport: null, locale: 'es-CL' });
const p = await ctx.newPage();
const log = (k: string, v: unknown) => console.log(`${k}: ${JSON.stringify(v)}`);
await p.addInitScript(() => localStorage.setItem('pausa-preferences', JSON.stringify({ state: { profileChosen: true }, version: 0 })));
await p.goto('http://localhost:5173/');
log('Chrome', await p.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]));
log('documentPictureInPicture disponible', await p.evaluate(() => 'documentPictureInPicture' in window));
await p.getByLabel('Escribe lo que necesitas').fill('Necesito un televisor hasta 200 mil');
await p.getByLabel('Escribe lo que necesitas').press('Enter');
await p.getByRole('heading', { name: 'Alternativas recomendadas' }).waitFor();
await p.locator('article').nth(1).getByRole('button', { name: 'Comprar con ayuda de PAUSA' }).click();
await p.getByRole('button', { name: /Activar mi asistente/ }).click();
await p.waitForTimeout(1500);
const pip = await p.evaluate(() => {
  const w = window.documentPictureInPicture?.window;
  return w ? { open: true, title: w.document.title, size: [w.innerWidth, w.innerHeight], text: w.document.body.innerText.slice(0, 300), styles: w.document.styleSheets.length, htmlClass: w.document.documentElement.className } : { open: false };
});
log('1. Apertura', pip);
await p.screenshot({ path: OUT + '/pip-main.png' });

// 2. Navegación al comercio desde la ventana flotante (si Playwright la expone como página).
const pages = ctx.pages();
log('2. Páginas visibles para Playwright', pages.map((x) => x.url()));
const pipPage = pages.find((x) => x !== p) ?? null;
if (pipPage) {
  log('2. Tamaño real de la ventana flotante', await pipPage.evaluate(() => [window.innerWidth, window.innerHeight]));
  await pipPage.screenshot({ path: OUT + '/pip-window.png' });
  const [store] = await Promise.all([ctx.waitForEvent('page', { timeout: 10000 }), pipPage.getByRole('link', { name: /Abrir/ }).first().click()]);
  await store.waitForLoadState();
  log('2. Tienda abierta en otra pestaña', store.url());
  await store.bringToFront();
  await p.waitForTimeout(800);
  log('3. Ventana flotante sigue abierta con la tienda al frente', await p.evaluate(() => Boolean(window.documentPictureInPicture?.window)));
  log('3. Estado de la guía (tienda abierta)', await p.evaluate(() => JSON.parse(sessionStorage.getItem('pausa-guide') ?? '{}').state?.storeOpened));
}
// 4. Sincronización, confirmaciones, voz y ayuda contextual dentro de la ventana flotante.
if (pipPage) {
  await pipPage.bringToFront();
  const before = await p.evaluate(() => JSON.parse(sessionStorage.getItem('pausa-guide') ?? '{}').state?.stepIndex);
  log('4. "Ya lo hice" bloqueado hasta confirmar', await pipPage.getByRole('button', { name: 'Ya lo hice' }).isDisabled());
  for (const cb of await pipPage.getByRole('checkbox').all()) await cb.check();
  await pipPage.getByRole('button', { name: 'Ya lo hice' }).click();
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => JSON.parse(sessionStorage.getItem('pausa-guide') ?? '{}').state?.stepIndex);
  log('4. Sincronización ventana → PAUSA (paso)', { before, after });
  log('4. Paso mostrado en la ventana', (await pipPage.locator('h2, h3').first().textContent())?.trim());
  await pipPage.getByRole('button', { name: 'Repetir' }).click();
  await p.waitForTimeout(300);
  log('4. Lectura por voz (speechSynthesis de PAUSA activo o en cola)', await p.evaluate(() => speechSynthesis.speaking || speechSynthesis.pending));
  log('4. Subtítulo visible en la ventana', await pipPage.getByText(/PAUSA está diciendo|Detener voz/).count());
  await p.evaluate(() => speechSynthesis.cancel());
  await pipPage.getByRole('button', { name: 'No lo encuentro' }).click();
  await pipPage.waitForTimeout(300);
  log('4. Ayuda contextual (texto de la ventana)', (await pipPage.locator('body').innerText()).replace(/\s+/g, ' ').slice(150, 520));
  await pipPage.getByRole('button', { name: 'Volver' }).first().click().catch(() => {});
}
// 5. Cierre y recuperación.
await p.evaluate(() => window.documentPictureInPicture?.window?.close());
await p.waitForTimeout(800);
await p.bringToFront();
const restored = await p.evaluate(() => ({ pipOpen: Boolean(window.documentPictureInPicture?.window), panel: document.querySelector('aside[aria-label="Guía de compra"]')?.textContent?.slice(0, 160) ?? null }));
log('5. Cierre y recuperación', restored);
await p.keyboard.press('Escape');
const reopen = p.getByRole('button', { name: /Ventana flotante/ });
if (await reopen.isVisible()) {
  await reopen.click();
  await p.waitForTimeout(1000);
  log('5. Reabrir en el mismo paso', await p.evaluate(() => ({ open: Boolean(window.documentPictureInPicture?.window), step: JSON.parse(sessionStorage.getItem('pausa-guide') ?? '{}').state?.stepIndex })));
}
await p.screenshot({ path: OUT + '/pip-restored.png' });
// 6. Navegador sin Document PiP: alternativa dentro de PAUSA.
const ctx2 = await b.newContext({ viewport: null, locale: 'es-CL' });
const q = await ctx2.newPage();
await q.addInitScript(() => {
  localStorage.setItem('pausa-preferences', JSON.stringify({ state: { profileChosen: true }, version: 0 }));
  Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true });
  delete (window as any).documentPictureInPicture;
});
await q.goto('http://localhost:5173/');
await q.getByLabel('Escribe lo que necesitas').fill('Necesito un televisor hasta 200 mil');
await q.getByLabel('Escribe lo que necesitas').press('Enter');
await q.getByRole('heading', { name: 'Alternativas recomendadas' }).waitFor();
await q.locator('article').nth(1).getByRole('button', { name: 'Comprar con ayuda de PAUSA' }).click();
log('6. Sin Document PiP: opciones ofrecidas', await q.getByRole('dialog').getByRole('button').allInnerTexts());
await q.screenshot({ path: OUT + '/pip-fallback.png' });
await b.close();
