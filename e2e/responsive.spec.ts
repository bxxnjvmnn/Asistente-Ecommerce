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
