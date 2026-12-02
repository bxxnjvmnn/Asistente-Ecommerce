import { describe, expect, it } from 'vitest';
import { analyzeRisk } from '../src';

describe('PAUSA Protect', () => {
  it('detecta pago fuera de la plataforma', () => {
    const r = analyzeRisk({ text: 'Si me transfieres directamente, puedo venderte el producto más barato' });
    expect(r.signals.map((s) => s.id)).toContain('off_platform_payment');
    expect(r.level).toBe('relevant_risk');
  });

  it('solicitud de código bancario es especialmente peligrosa', () => {
    const r = analyzeRisk({ text: 'Hola, para liberar tu pedido envíame el código que te llegó por SMS' });
    expect(r.level).toBe('dangerous');
    expect(r.signals[0].id).toBe('auth_code');
  });

  it('solicitud de clave', () => {
    expect(analyzeRisk({ text: 'Necesito tu clave del banco para devolverte el dinero' }).level).toBe('dangerous');
  });

  it('dominio que imita a un comercio conocido', () => {
    const r = analyzeRisk({ url: 'https://falabella-ofertas.xyz/lavadora' });
    expect(r.signals.map((s) => s.id)).toContain('lookalike_domain');
    expect(r.level).toBe('relevant_risk');
  });

  it('typosquatting con caracteres sustituidos', () => {
    const r = analyzeRisk({ url: 'https://www.ripIey.cl/oferta'.toLowerCase().replace('ripiey', 'r1pley') });
    expect(r.signals.map((s) => s.id)).toContain('lookalike_domain');
  });

  it('dominio oficial sin señales, pero sin certificarlo', () => {
    const r = analyzeRisk({ url: 'https://www.falabella.com/falabella-cl/product/123' });
    expect(r.level).toBe('none_detected');
    expect(r.uncertainty).toMatch(/No es una certificación/);
  });

  it('un comercio desconocido no se marca como fraude', () => {
    const r = analyzeRisk({ url: 'https://www.ferreteriadonjuan.cl/taladro' });
    expect(r.level).toBe('none_detected');
    expect(r.context).toMatch(/no significa que sea fraudulento/);
  });

  it('no confunde palabras comunes con marcas', () => {
    expect(analyzeRisk({ url: 'https://liderazgo.cl' }).level).toBe('none_detected');
  });

  it('protocolo peligroso', () => {
    expect(analyzeRisk({ url: 'javascript:alert(1)' }).level).toBe('dangerous');
  });

  it('urgencia + premio suman riesgo relevante', () => {
    const r = analyzeRisk({ text: '¡Ganaste un premio! Solo por hoy, paga solo el envío' });
    expect(r.level).toBe('relevant_risk');
  });

  it('mensaje normal no genera alarma', () => {
    expect(analyzeRisk({ text: 'Tu pedido fue despachado y llegará el jueves' }).level).toBe('none_detected');
  });

  it('nunca entrega porcentajes de probabilidad', () => {
    const r = analyzeRisk({ text: 'transfiéreme a mi cuenta rut' });
    expect(JSON.stringify(r)).not.toMatch(/\d+\s?%/);
  });
});
