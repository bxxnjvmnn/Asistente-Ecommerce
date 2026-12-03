/**
 * Diagnóstico REAL del reconocimiento de voz (no simulado): navegador real (Chrome o Brave instalados)
 * y audio real (un WAV, como micrófono simulado del navegador o reproducido por los parlantes).
 * No es parte de `npm test` ni `test:e2e`: necesita pantalla, `npm run dev` y, para la nube, internet.
 *
 * Uso:  npm run check:voice -- <chrome|brave> <wav> [idioma=es-CL] [cloud|local|both]
 *   DIRECT=1    abre el navegador como un usuario (sin banderas de automatización) y solo se conecta por CDP
 *   REALMIC=1   usa el micrófono real del equipo (el WAV se reproduce con afplay)
 *   INSTALL=es-CL  instala antes el paquete de idioma para reconocimiento local (SpeechRecognition.install)
 *   PROFILE=dir perfil reutilizable (para no descargar el paquete de idioma cada vez)
 *   APP=1       además prueba el botón de micrófono de PAUSA en esa página
 * Crear un WAV en español (macOS):  say -v Paulina -o voz.wav --data-format=LEI16@48000 "[[slnc 1200]] Necesito una lavadora"
 */
import { chromium } from '@playwright/test';
const [which = 'chrome', wav, lang = 'es-CL', modes = 'both'] = process.argv.slice(2);
// REALMIC=1: micrófono real del equipo (el WAV se reproduce por los parlantes con afplay).
const realMic = process.env.REALMIC === '1';
const args = realMic ? ['--use-fake-ui-for-media-stream'] : ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`];
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Modo "directo": Chrome lanzado como un usuario (perfil nuevo, sin las banderas de automatización de Playwright);
// Playwright solo se conecta por CDP para leer los eventos.
const direct = process.env.DIRECT === '1';
let b, ctx, proc;
if (direct) {
  const bin = which === 'brave' ? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  proc = spawn(bin, [`--user-data-dir=${process.env.PROFILE ?? mkdtempSync(join(tmpdir(), 'voz-'))}`, '--remote-debugging-port=9333', '--no-first-run', '--no-default-browser-check', ...args, 'about:blank'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 3000));
  b = await chromium.connectOverCDP('http://127.0.0.1:9333');
  ctx = b.contexts()[0];
} else {
  b = which === 'brave'
    ? await chromium.launch({ executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', headless: false, args })
    : await chromium.launch({ channel: 'chrome', headless: false, args });
  ctx = await b.newContext({ locale: 'es-CL', permissions: ['microphone'] });
}
const p = await ctx.newPage();
p.on('console', (m) => console.log('[page]', m.text()));
await p.goto('http://localhost:5173/');
await p.waitForLoadState('networkidle');
await p.waitForTimeout(1000);
const step = async (name: string, js: string, ms = 20000) => {
  const r = await Promise.race([p.evaluate(js), new Promise((res) => setTimeout(() => res(`TIMEOUT ${ms}ms`), ms))]);
  console.log(name + ':', typeof r === 'string' ? r : JSON.stringify(r));
};
await step('detección', `(async () => { const w = window; const C = w.SpeechRecognition ?? w.webkitSpeechRecognition; return {
  ua: navigator.userAgent.match(/(Chrome|Brave)\\/[\\d.]+/g), brave: typeof navigator.brave, secure: window.isSecureContext,
  SpeechRecognition: 'SpeechRecognition' in w, webkit: 'webkitSpeechRecognition' in w,
  available: typeof C?.available, install: typeof C?.install, processLocally: C ? 'processLocally' in C.prototype : false,
  mic: await navigator.permissions.query({ name: 'microphone' }).then((s) => s.state).catch(String) }; })()`);
for (const l of [lang, 'es-ES', 'es-MX', 'en-US']) for (const local of [true, false])
  await step(`available ${l} ${local ? 'local' : 'nube'}`, `(async () => { const C = window.SpeechRecognition ?? window.webkitSpeechRecognition; if (typeof C?.available !== 'function') return 'sin available()'; try { return await C.available({ langs: ['${l}'], processLocally: ${local} }); } catch (e) { return 'ERR ' + e.name + ': ' + e.message; } })()`, 8000);
const run = (local: boolean, l: string) => `new Promise((resolve) => {
  const C = window.SpeechRecognition ?? window.webkitSpeechRecognition; const t0 = performance.now(); const ev = []; let text = '';
  const log = (n) => { const s = Math.round(performance.now() - t0) + 'ms ' + n; ev.push(s); console.log(s); };
  const rec = new C(); rec.lang = '${l}'; rec.interimResults = true; rec.continuous = false;
  if (${local}) { try { rec.processLocally = true; } catch (e) { log('processLocally ERR ' + e.message); } }
  for (const n of ['start','audiostart','soundstart','speechstart','speechend','soundend','audioend','nomatch']) rec.addEventListener(n, () => log(n));
  rec.onresult = (e) => { const r = e.results[e.results.length - 1]; text = r[0].transcript; log('result final=' + r.isFinal + ' "' + text + '"'); };
  rec.onerror = (e) => log('ERROR error=' + e.error + ' message="' + e.message + '"');
  rec.onend = () => { log('end'); resolve({ text, ev }); };
  try { rec.start(); } catch (e) { resolve('start lanzó ' + e.message); }
  setTimeout(() => { try { rec.abort(); } catch {} }, 14000);
})`;
if (process.env.INSTALL) {
  // install() necesita un gesto: se ejecuta dentro de un clic real.
  await p.evaluate(`(() => { const b = document.createElement('button'); b.id = 'inst'; b.textContent = 'instalar'; b.style.cssText = 'position:fixed;top:0;left:0;z-index:99999'; document.body.append(b);
    b.onclick = () => { const C = window.SpeechRecognition; window.__inst = C.install({ langs: ['${process.env.INSTALL}'], processLocally: true }).then((r) => 'install=' + r, (e) => 'install ERR ' + e.name + ': ' + e.message); }; })()`);
  await p.click('#inst');
  await step('instalación ' + process.env.INSTALL, 'window.__inst', 180000);
  for (let i = 0; i < 12; i++) {
    const st = await p.evaluate(`window.SpeechRecognition.available({ langs: ['${process.env.INSTALL}'], processLocally: true })`);
    console.log('estado local', process.env.INSTALL, st);
    if (st === 'available') break;
    await p.waitForTimeout(5000);
  }
}
if (realMic) setTimeout(() => spawn('afplay', [wav], { stdio: 'ignore' }), 1500);
if (modes !== 'local') await step(`reconocimiento NUBE ${lang}${realMic ? ' (micrófono real)' : ''}`, run(false, lang), 20000);
if (modes !== 'cloud') await step(`reconocimiento LOCAL ${lang}`, run(true, lang), 20000);
if (process.env.APP === '1') {
  await p.goto('http://localhost:5173/');
  await p.waitForLoadState('networkidle');
  const mic = p.getByRole('button', { name: /Buscar por voz|no disponible/ });
  console.log('app: botón de micrófono', JSON.stringify({ label: await mic.getAttribute('aria-label'), disabled: await mic.isDisabled(), title: await mic.getAttribute('title') }));
  if (!(await mic.isDisabled())) {
    await mic.click();
    const accept = p.getByRole('button', { name: /Entiendo, activar el micrófono/ });
    if (await accept.isVisible().catch(() => false)) await accept.click();
    await p.waitForTimeout(6000);
    const alert = p.getByRole('alert').filter({ hasText: /micrófono|voz|escuch|reconocimiento/i });
    console.log('app: aviso mostrado', (await alert.count()) ? JSON.stringify(await alert.first().innerText()) : '(ninguno)');
  }
}
await b.close();
proc?.kill();
