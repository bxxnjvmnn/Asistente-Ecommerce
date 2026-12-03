import { ASSISTANT_DATA_RULES, toolDefinitionsForAgent } from '../src';

/** Imprime las 18 herramientas (JSON Schema) y las reglas de datos para configurar el agente de voz. */
console.log(JSON.stringify({ rules: ASSISTANT_DATA_RULES, tools: toolDefinitionsForAgent() }, null, 2));
