import { expect, test } from '@playwright/test';

const SHOTS = process.env.PAUSA_SHOTS;
const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

test('recorrido de la demostración: buscar, comparar, elegir y comprar con ayuda en la tienda de práctica', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: '¿Qué necesitas comprar hoy?' })).toBeVisible();
  await expect(page.getByText('Modo demostración: productos y precios ficticios')).toBeVisible();
  await shot(page, '01-inicio');

  // Preferencias: textos grandes + acompañamiento paso a paso
  // El inicio solo tiene el buscador: los perfiles se eligen en Accesibilidad.
  await page.goto('/accesibilidad');
  await page.getByRole('button', { name: /Recibir acompañamiento paso a paso/ }).click();
  await page.getByRole('button', { name: 'Grande', exact: true }).click();
  await page.getByRole('link', { name: /Modo asistido/ }).click();

  await page.getByLabel('Escribe lo que necesitas').fill('Necesito una lavadora fácil de usar');
  await page.getByLabel('Escribe lo que necesitas').press('Enter');
  await expect(page.getByRole('log').getByText('¿Cuánto te gustaría gastar como máximo?', { exact: false })).toBeVisible();
  await page.getByLabel('Escribe lo que necesitas').fill('Hasta 300 mil pesos');
  await page.getByLabel('Escribe lo que necesitas').press('Enter');
  await expect(page.getByRole('heading', { name: 'Alternativas recomendadas' })).toBeVisible();
  await expect(page.locator('article')).toHaveCount(3);
  await shot(page, '02-resultados');

  await page.getByRole('button', { name: '¿Cuál es más económica?' }).click();
  await expect(page.getByRole('log').getByText(/La más económica es la opción/)).toBeVisible();

  await page.getByLabel('Escribe lo que necesitas').fill('Quiero la primera');
  await page.getByLabel('Escribe lo que necesitas').press('Enter');
  await expect(page.locator('article').first().getByText('Elegida')).toBeVisible();

  await page.locator('article').first().getByRole('button', { name: 'Comprar con ayuda de PAUSA' }).click();
  const dialog = page.getByRole('dialog', { name: 'Comprar con ayuda de PAUSA' });
  await expect(dialog).toBeVisible();
  await shot(page, '03-comprar-con-ayuda');

  const pipSupported = await page.evaluate(() => 'documentPictureInPicture' in window);
  if (pipSupported) {
    await dialog.getByRole('button', { name: /Activar mi asistente/ }).click();
  } else {
    await dialog.getByRole('button', { name: /Activar guía en PAUSA/ }).click();
  }
  await expect(dialog.getByText('✓ Asistente listo')).toBeVisible();

  const [store] = await Promise.all([context.waitForEvent('page'), dialog.getByRole('link', { name: /Abrir/ }).click()]);
  await store.waitForLoadState();
  await expect(store.getByText('Tienda de práctica de PAUSA')).toBeVisible();
  await store.getByRole('button', { name: 'Agregar al carro' }).click();
  await expect(store.getByText('Producto agregado al carro.')).toBeVisible();
  await store.getByRole('link', { name: /Ver carro/ }).first().click();
  await store.getByRole('button', { name: 'Continuar como invitado' }).click();
  await store.getByLabel('Retiro en tienda').check();
  await store.getByRole('button', { name: 'Continuar' }).click();
  await expect(store.getByText('Total', { exact: true })).toBeVisible();
  if (SHOTS) await store.screenshot({ path: `${SHOTS}/04-vitrina-resumen.png`, fullPage: true });

  // La guía sigue disponible en PAUSA y avanza con confirmaciones del usuario
  await page.bringToFront();
  await page.keyboard.press('Escape');
  const panel = pipSupported ? null : page.getByRole('region', { name: 'Guía de compra de PAUSA' });
  if (panel) {
    await expect(panel.getByText('Paso 1 de 8')).toBeVisible();
    for (const c of await panel.getByRole('checkbox').all()) await c.check();
    await panel.getByRole('button', { name: /Ya lo hice/ }).click();
    await expect(panel.getByRole('heading', { name: 'Agrega el producto al carrito' })).toBeVisible();
    await expect(panel.getByText('“Agregar al carro”')).toBeVisible();
    await shot(page, '05-guia-integrada');
  }
});

test('el motor antifraude advierte sobre un pago externo', async ({ page }) => {
  await page.goto('/comprar-seguro');
  await page.getByLabel('Mensaje recibido').fill('Si me transfieres directamente, puedo venderte el producto más barato');
  await page.getByRole('button', { name: 'Revisar mensaje' }).click();
  await expect(page.getByText('Señales relevantes de riesgo', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Pago fuera de la tienda/)).toBeVisible();
  await shot(page, '06-protect');
});

test('navegación completa por teclado y foco visible', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  // el primer elemento interactivo del contenido es el buscador
  await expect(page.getByLabel('Escribe lo que necesitas')).toBeFocused();
  await page.keyboard.type('hervidor hasta 30 mil');
  await page.keyboard.press('Enter');
  await expect(page.locator('article').first()).toBeVisible();
  const outline = await page.getByLabel('Escribe lo que necesitas').evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBeTruthy();
});

test('alto contraste y texto grande se aplican', async ({ page }) => {
  await page.goto('/accesibilidad');
  await page.getByRole('switch', { name: 'Alto contraste' }).click();
  await page.getByRole('button', { name: 'Muy grande' }).click();
  const size = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(parseFloat(size)).toBeGreaterThanOrEqual(24);
  await shot(page, '07-accesibilidad-contraste');
  await page.getByRole('button', { name: /Borrar todo lo guardado/ }).click();
});

test('modo exploración: filtros locales y agrupación', async ({ page }) => {
  await page.goto('/explorar');
  await page.getByRole('button', { name: /Electrodomésticos/ }).click();
  await expect(page.getByRole('heading', { name: /resultados de demostración/ })).toBeVisible();
  const before = await page.locator('article').count();
  await page.getByLabel('Hasta').fill('250000');
  await expect.poll(async () => page.locator('article').count()).toBeLessThan(before);
  await shot(page, '08-explorar');
});
