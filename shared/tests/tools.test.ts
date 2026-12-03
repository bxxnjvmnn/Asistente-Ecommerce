import { describe, expect, it } from 'vitest';
import { ToolParams, TOOL_DESCRIPTIONS, toolDefinitionsForAgent } from '../src';

describe('Definiciones de herramientas para el agente', () => {
  it('18 herramientas, cada una con descripción y JSON Schema de objeto', () => {
    const defs = toolDefinitionsForAgent();
    expect(defs).toHaveLength(18);
    expect(Object.keys(TOOL_DESCRIPTIONS).sort()).toEqual(Object.keys(ToolParams).sort());
    for (const d of defs) {
      expect(d.description.length).toBeGreaterThan(20);
      expect(d.parameters).toMatchObject({ type: 'object' });
    }
    const nav = defs.find((d) => d.name === 'navigateTo')!.parameters as { properties: { page: { enum: string[] } } };
    expect(nav.properties.page.enum).toContain('comprar-seguro');
  });
});
