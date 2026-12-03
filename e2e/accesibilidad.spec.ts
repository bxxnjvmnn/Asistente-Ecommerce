import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Comprobaciones automáticas de accesibilidad (axe-core + pruebas de comportamiento).
 * Detectan una parte de los problemas: NO reemplazan una auditoría WCAG ni pruebas con
 * lectores de pantalla y personas usuarias.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function axe(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const detail = serious.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} elementos · ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`).join('\n');
  const minor = r.violations.filter((v) => !serious.includes(v));
  // Las de menor impacto se informan (no fallan la prueba) para revisarlas a mano.
  if (minor.length) console.log(`[axe] ${label}: ${minor.map((v) => `${v.id} (${v.impact}, ${v.nodes.length})`).join(', ')}`);
  expect(serious, `${label}\n${detail}`).toEqual([]);
}

async function searchDemo(page: Page) {
  await page.goto('/');
  await page.getByLabel('Escribe lo que necesitas').fill('Necesito una lavadora hasta 300 mil');
  await page.getByLabel('Escribe lo que necesitas').press('Enter');
  await expect(page.getByRole('heading', { name: 'Alternativas recomendadas' })).toBeVisible();
}

test.describe('Accesibilidad', () => {
  for (const variant of ['estándar', 'alto contraste y texto muy grande'] as const) {
    test(`sin infracciones graves de axe-core (${variant})`, async ({ page }) => {
      if (variant !== 'estándar') {
        await page.addInitScript(() => {
          localStorage.setItem('pausa-preferences', JSON.stringify({ state: { fontScale: 1.5, highContrast: true, largeButtons: true, profileChosen: true }, version: 0 }));
        });
      }
      await page.goto('/');
      await axe(page, `inicio (${variant})`);
      await searchDemo(page);
      await axe(page, `resultados (${variant})`);
      await page.locator('article').first().getByRole('button', { name: 'Comprar con ayuda de PAUSA' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await axe(page, `diálogo comprar con ayuda (${variant})`);
      await page.keyboard.press('Escape');
      for (const path of ['/explorar', '/comparar', '/comprar-seguro', '/accesibilidad', '/privacidad', '/guia', '/vitrina/carro', '/vitrina/p/demo-001']) {
        await page.goto(path);
        await expect(page.locator('h1').first()).toBeVisible();
        await axe(page, `${path} (${variant})`);
      }
    });
  }

  test('las adaptaciones cambian realmente la interfaz', async ({ page }) => {
    await page.goto('/accesibilidad');
    const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main p') ?? document.body).fontSize));
    const before = await size();
    await page.getByRole('button', { name: 'Muy grande', exact: true }).click();
    expect(await size()).toBeGreaterThanOrEqual(before * 1.4);
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const bgBefore = await bg();
    await page.getByRole('switch', { name: /Alto contraste/ }).or(page.getByRole('checkbox', { name: /Alto contraste/ })).first().click();
    await expect(page.locator('html')).toHaveClass(/a11y-contrast/);
    expect(await bg()).not.toBe(bgBefore);
    // Persisten al recargar (LocalStorage, solo preferencias de uso).
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/a11y-contrast/);
    expect(await size()).toBeGreaterThanOrEqual(before * 1.4);
  });

  test('todo el recorrido funciona solo con teclado', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
    await page.getByLabel('Escribe lo que necesitas').focus();
    await page.keyboard.type('Necesito una lavadora hasta 300 mil');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Alternativas recomendadas' })).toBeVisible();
    const buy = page.locator('article').first().getByRole('button', { name: 'Comprar con ayuda de PAUSA' });
    await buy.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Comprar con ayuda de PAUSA' });
    await expect(dialog).toBeVisible();
    // El foco queda dentro del diálogo y vuelve al botón al cerrarlo.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(buy).toBeFocused();
    // Foco visible: el elemento enfocado tiene contorno.
    const outline = await buy.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
  });

  test('sin reconocimiento de voz: alternativa escrita completa y respuestas en texto', async ({ page }) => {
    await page.addInitScript(() => {
      // Simula un navegador sin Web Speech API.
      Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
    });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Buscar hablando no está disponible en este navegador' })).toBeDisabled();
    await page.getByLabel('Escribe lo que necesitas').fill('Necesito una lavadora hasta 300 mil');
    await page.getByLabel('Escribe lo que necesitas').press('Enter');
    // Todo lo que PAUSA dice queda escrito en la conversación (transcripción).
    await expect(page.getByRole('log').getByText(/Encontré \d+ opciones/)).toBeVisible();
    // Hay una región para lectores de pantalla con los anuncios.
    await expect(page.locator('[aria-live="polite"]').first()).toBeAttached();
  });

  test('consentimiento de voz: accesible, con alternativa escrita y foco que vuelve al micrófono', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('pausa-preferences', JSON.stringify({ state: { profileChosen: true }, version: 0 }));
      class FakeRec { start() {} stop() {} abort() {} }
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: FakeRec, configurable: true });
    });
    await page.goto('/');
    const mic = page.getByRole('button', { name: 'Buscar hablando (micrófono)' });
    await mic.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Antes de usar el micrófono' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Prefiero escribir/ })).toBeVisible();
    await axe(page, 'consentimiento de voz');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(mic).toBeFocused();
  });

  test('reducir movimiento: preferencia del sistema y de PAUSA anulan animaciones y transiciones', async ({ page }) => {
    // Elemento con transición propia (botones de PAUSA): sin preferencia dura más de 0 s.
    const dur = () => page.evaluate(() => getComputedStyle(document.querySelector('.btn-primary, .btn-secondary')!).transitionDuration);
    await page.goto('/accesibilidad');
    await page.locator('.btn-primary, .btn-secondary').first().waitFor();
    expect(parseFloat(await dur())).toBeGreaterThan(0.01);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(parseFloat(await dur())).toBeLessThan(0.01);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/accesibilidad');
    await page.getByRole('switch', { name: /Reducir animaciones/ }).click();
    await expect(page.locator('html')).toHaveClass(/a11y-reduce-motion/);
    expect(parseFloat(await dur())).toBeLessThan(0.01);
  });

  test('resultados y verificación se anuncian en regiones vivas, con texto (no solo color)', async ({ page }) => {
    await searchDemo(page);
    const card = page.locator('article').first();
    // Estado de la ficha siempre escrito en la tarjeta.
    await expect(card.getByText(/Producto ficticio de demostración|Precio confirmado|Pendiente de confirmación|Precio leído/)).toBeVisible();
    // La conversación es un registro accesible y hay una región de estado para lectores de pantalla.
    await expect(page.getByRole('log')).toBeVisible();
    expect(await page.locator('[aria-live="polite"]').count()).toBeGreaterThan(0);
  });

  test('ayuda por voz: se activa con el teclado y pide al navegador leer la página y los controles', async ({ page }) => {
    // Se registra lo que PAUSA envía a la voz de Chrome (no se comprueba el audio; ver VALIDACION_MANUAL §13).
    await page.addInitScript(() => {
      const w = window as unknown as { __spoken: string[] };
      w.__spoken = [];
      window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => void w.__spoken.push(u.text);
    });
    const spoken = () => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
    await page.goto('/');
    const btn = page.getByRole('button', { name: 'Ayuda por voz' });
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    for (let i = 0; i < 6 && !(await btn.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(btn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect((await spoken()).at(-1)).toMatch(/^Ayuda por voz activada/);
    await page.keyboard.press('Tab');
    await expect.poll(async () => (await spoken()).at(-1)).toMatch(/ir al inicio.*enlace/);
    await page.getByRole('link', { name: /Modo exploración/ }).click();
    await expect.poll(async () => (await spoken()).at(-1)).toMatch(/^Explorar productos\. Todos los resultados válidos/);
  });
});
