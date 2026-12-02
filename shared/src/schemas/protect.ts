import { z } from 'zod';

export const MAX_PROTECT_TEXT = 2000;

export const RiskLevelSchema = z.enum(['none_detected', 'caution', 'relevant_risk', 'dangerous']);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  none_detected: 'Sin señales claras detectadas',
  caution: 'Se recomienda precaución',
  relevant_risk: 'Señales relevantes de riesgo',
  dangerous: 'Solicitud especialmente peligrosa',
};

export const RiskSignalSchema = z.object({
  id: z.string(),
  label: z.string(),
  explanation: z.string(),
  /** observed = aparece en el texto/enlace; unverified = no podemos comprobarlo. */
  evidence: z.enum(['observed', 'unverified']),
  severity: z.number().int().min(1).max(4),
  matchedText: z.string().nullable(),
});
export type RiskSignal = z.infer<typeof RiskSignalSchema>;

export const RiskAnalysisSchema = z.object({
  level: RiskLevelSchema,
  levelLabel: z.string(),
  signals: z.array(RiskSignalSchema),
  summary: z.string(),
  recommendation: z.string(),
  context: z.string(),
  /** Siempre explícito: PAUSA no certifica comercios. */
  uncertainty: z.string(),
});
export type RiskAnalysis = z.infer<typeof RiskAnalysisSchema>;

export const ProtectRequestSchema = z
  .object({
    text: z.string().max(MAX_PROTECT_TEXT).optional(),
    url: z.string().max(2048).optional(),
  })
  .refine((v) => Boolean(v.text?.trim()) || Boolean(v.url?.trim()), {
    message: 'Debes enviar un mensaje o un enlace para analizar.',
  });
export type ProtectRequest = z.infer<typeof ProtectRequestSchema>;
