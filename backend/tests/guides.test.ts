import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { testConfig } from './helpers';

const app = createApp(testConfig());

describe('Guías', () => {
  it('lista guías con conteo de pasos verificados', async () => {
    const res = await request(app).get('/api/guides');
    const ids = res.body.guides.map((g: any) => g.retailerId);
    expect(ids).toEqual(expect.arrayContaining(['falabella', 'ripley', 'paris', 'generic', 'vitrina']));
    const fala = res.body.guides.find((g: any) => g.retailerId === 'falabella');
    expect(fala.verifiedSteps).toBeGreaterThan(0);
    const rip = res.body.guides.find((g: any) => g.retailerId === 'ripley');
    expect(rip.verifiedSteps).toBe(0);
  });

  it('Falabella usa solo etiquetas verificadas en los pasos marcados', async () => {
    const res = await request(app).get('/api/guides/falabella');
    const add = res.body.guide.steps.find((s: any) => s.id === 'add_to_cart');
    expect(add.buttonLabels).toEqual(['Agregar al Carro']);
    expect(add.verificationStatus).toBe('verified_public');
    expect(add.sourceUrl).toMatch(/^https:\/\/www\.falabella\.com/);
    // pasos no revisados siguen siendo generales
    expect(res.body.guide.steps.find((s: any) => s.id === 'payment').verificationStatus).toBe('general');
  });

  it('Ripley sin verificación no inventa etiquetas: usa la guía general con aviso', async () => {
    const res = await request(app).get('/api/guides/ripley');
    expect(res.body.guide.steps.every((s: any) => s.verificationStatus === 'general')).toBe(true);
    expect(res.body.guide.limitations.join(' ')).toMatch(/403/);
  });

  it('comercio desconocido → guía genérica', async () => {
    const res = await request(app).get('/api/guides/tiendadesconocida');
    expect(res.body.specific).toBe(false);
    expect(res.body.guide.retailerId).toBe('generic');
    expect(res.body.guide.steps).toHaveLength(8);
  });

  it('pasos sensibles marcados para suspender el micrófono', async () => {
    const res = await request(app).get('/api/guides/generic');
    const sensitive = res.body.guide.steps.filter((s: any) => s.sensitive).map((s: any) => s.id);
    expect(sensitive).toEqual(['login', 'payment']);
  });

  it('productos demo usan la guía de la tienda de práctica', async () => {
    const res = await request(app).get('/api/guides/demo-austral');
    expect(res.body.guide.retailerId).toBe('vitrina');
  });

  it('rechaza identificadores inválidos', async () => {
    expect((await request(app).get('/api/guides/..%2F..%2Fetc')).status).toBe(400);
  });
});
