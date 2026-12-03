import { expect, test } from '@playwright/test';

test('interfaz en celular', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Escribe lo que necesitas').fill('Busco un celular con letras grandes hasta 100 mil');
  await page.getByLabel('Escribe lo que necesitas').press('Enter');
  await expect(page.locator('article').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  if (process.env.PAUSA_SHOTS) await page.screenshot({ path: `${process.env.PAUSA_SHOTS}/09-celular.png`, fullPage: true });
});

test('celular: menú plegable, modos visibles, texto muy grande sin desbordes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pausa-preferences', JSON.stringify({ state: { fontScale: 1.5, profileChosen: true }, version: 0 })));
  await page.goto('/');
  const modes = page.getByRole('navigation', { name: 'Modalidad' });
  await expect(modes.getByRole('link', { name: /Modo exploración/ })).toBeVisible();
  const menu = page.getByRole('button', { name: /Menú/ });
  const viewport = page.viewportSize()!;
  if (viewport.width < 1280) {
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Accesibilidad' })).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Accesibilidad' }).click();
    await expect(page).toHaveURL(/accesibilidad/);
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Comprar seguro' })).toBeHidden(); // se cierra al navegar
  }
  for (const path of ['/', '/explorar', '/privacidad', '/accesibilidad']) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
