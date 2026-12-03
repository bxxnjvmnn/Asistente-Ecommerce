import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { checkPublicHttpUrl, isPrivateIp } from '../src/security/urlSafety';
import { toPlainText } from '../src/security/sanitize';
import { testConfig } from './helpers';

describe('Protección SSRF', () => {
  it.each([
    'http://localhost/admin', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://169.254.169.254/latest/meta-data',
    'http://[::1]/', 'file:///etc/passwd', 'ftp://example.com', 'javascript:alert(1)', 'http://user:pass@tienda.cl/',
    'http://tienda.cl:8080/', 'http://2130706433/', 'http://0x7f.0x0.0x0.0x1/', 'http://intranet/', 'http://servidor.internal/',
  ])('rechaza %s', (url) => {
    expect(checkPublicHttpUrl(url).ok).toBe(false);
  });
  it('acepta URLs públicas http/https', () => {
    expect(checkPublicHttpUrl('https://www.falabella.com/falabella-cl/product/1').ok).toBe(true);
    expect(checkPublicHttpUrl('https://www.falabella.com/x', { requireHttps: true }).ok).toBe(true);
    expect(checkPublicHttpUrl('http://www.falabella.com/x', { requireHttps: true }).ok).toBe(false);
  });
  it('identifica IPs privadas', () => {
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });
});

describe('Saneamiento de contenido externo', () => {
  it('elimina HTML, scripts y caracteres de control', () => {
    expect(toPlainText('<script>alert(1)</script><b>Lavadora</b>‮ 8kg')).toBe('Lavadora 8kg');
    expect(toPlainText('[click](javascript:alert(1))')).toBe('click');
  });
});

describe('POST /api/protect/analyze', () => {
  const app = createApp(testConfig());
  it('analiza mensaje de pago externo', async () => {
    const res = await request(app).post('/api/protect/analyze').send({ text: 'Si me transfieres directamente te lo dejo más barato' });
    expect(res.status).toBe(200);
    expect(res.body.level).toBe('relevant_risk');
  });
  it('no descarga URLs: un destino interno solo se analiza como texto', async () => {
    const res = await request(app).post('/api/protect/analyze').send({ url: 'http://169.254.169.254/latest' });
    expect(res.status).toBe(200);
    expect(res.body.signals.map((s: any) => s.id)).toContain('ip_host');
  });
  it('exige texto o enlace', async () => {
    expect((await request(app).post('/api/protect/analyze').send({})).status).toBe(400);
  });
  it('limita la longitud', async () => {
    expect((await request(app).post('/api/protect/analyze').send({ text: 'a'.repeat(5000) })).status).toBe(400);
  });
});

describe('CORS restringido', () => {
  it('no autoriza orígenes desconocidos', async () => {
    const app = createApp(testConfig());
    const res = await request(app).get('/api/health').set('Origin', 'https://malicioso.example');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://malicioso.example');
    const ok = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('Límite general de solicitudes', () => {
  it('responde 429 con un mensaje comprensible en JSON (no "No pudimos conectar")', async () => {
    const app = createApp(testConfig());
    let res = await request(app).get('/api/health');
    for (let i = 0; i < 120 && res.status !== 429; i++) res = await request(app).get('/api/health');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('rate_limited');
    expect(res.body.error.message).toMatch(/Espera un minuto/);
  });
});
