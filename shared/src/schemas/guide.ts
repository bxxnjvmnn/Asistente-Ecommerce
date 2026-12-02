import { z } from 'zod';

/**
 * - verified_public: etiqueta o acción observada en una página pública del comercio.
 * - general: instrucción general válida para la mayoría de las tiendas (no específica).
 * - pending_review: falta revisarla en el comercio; se muestra con aviso.
 */
export const VerificationStatusSchema = z.enum(['verified_public', 'general', 'pending_review']);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const GuideStageSchema = z.enum([
  'review_product',
  'add_to_cart',
  'review_cart',
  'login',
  'delivery',
  'final_cost',
  'payment',
  'confirmation',
]);
export type GuideStage = z.infer<typeof GuideStageSchema>;

export const GuideStepSchema = z.object({
  id: GuideStageSchema,
  title: z.string(),
  instruction: z.string(),
  /** Nombres de botones a buscar. Si el paso no está verificado, son ejemplos comunes. */
  buttonLabels: z.array(z.string()),
  helpInstruction: z.string(),
  alternativePaths: z.array(z.string()),
  securityTip: z.string().nullable(),
  verificationStatus: VerificationStatusSchema,
  sourceUrl: z.string().nullable(),
  /** Paso sensible: se suspende el micrófono (contraseñas, pagos). */
  sensitive: z.boolean(),
  checklist: z.array(z.string()),
});
export type GuideStep = z.infer<typeof GuideStepSchema>;

export const RetailGuideSchema = z.object({
  retailerId: z.string(),
  retailerName: z.string(),
  allowedDomains: z.array(z.string()),
  lastReviewedAt: z.string().nullable(),
  reviewedLayout: z.string().nullable(),
  sourceUrls: z.array(z.string()),
  limitations: z.array(z.string()),
  steps: z.array(GuideStepSchema).min(1),
});
export type RetailGuide = z.infer<typeof RetailGuideSchema>;

export const GuideSummarySchema = z.object({
  retailerId: z.string(),
  retailerName: z.string(),
  allowedDomains: z.array(z.string()),
  lastReviewedAt: z.string().nullable(),
  verifiedSteps: z.number(),
  totalSteps: z.number(),
});
export type GuideSummary = z.infer<typeof GuideSummarySchema>;
