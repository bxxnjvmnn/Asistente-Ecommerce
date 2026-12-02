import { GuideStepSchema, registrableDomain, RetailGuideSchema, type GuideSummary, type RetailGuide } from '@pausa/shared';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * Guías por comercio mediante adaptadores.
 * Los datos viven en ./data/*.json: se actualizan sin tocar el código.
 * Un adaptador específico parte de la guía general y solo reemplaza lo VERIFICADO
 * para ese comercio. Si no hay nada verificado, la guía es la general con aviso explícito
 * (no se presenta la misma guía disfrazada con otro nombre).
 */
const OverrideFileSchema = RetailGuideSchema.omit({ steps: true }).extend({
  stepOverrides: z.record(z.string(), GuideStepSchema.partial()),
});

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./data/${name}.json`, import.meta.url), 'utf8'));
}

export interface GuideAdapter {
  readonly retailerId: string;
  matchesMerchant(merchantId: string): boolean;
  matchesUrl(url: string): boolean;
  build(): RetailGuide;
}

class GenericRetailGuide implements GuideAdapter {
  readonly retailerId = 'generic';
  private readonly guide = RetailGuideSchema.parse(readJson('generic'));
  matchesMerchant() {
    return false;
  }
  matchesUrl() {
    return false;
  }
  build(): RetailGuide {
    return structuredClone(this.guide);
  }
}

class OverrideGuide implements GuideAdapter {
  private readonly data: z.infer<typeof OverrideFileSchema>;
  constructor(
    file: string,
    private readonly base: GenericRetailGuide,
    private readonly merchantIds: string[],
  ) {
    this.data = OverrideFileSchema.parse(readJson(file));
  }
  get retailerId() {
    return this.data.retailerId;
  }
  matchesMerchant(merchantId: string) {
    return this.merchantIds.includes(merchantId);
  }
  matchesUrl(url: string) {
    try {
      return this.data.allowedDomains.includes(registrableDomain(new URL(url).hostname));
    } catch {
      return false;
    }
  }
  build(): RetailGuide {
    const base = this.base.build();
    const { stepOverrides, ...meta } = this.data;
    const steps = base.steps.map((s) => ({ ...s, ...(stepOverrides[s.id] ?? {}) }));
    return RetailGuideSchema.parse({ ...meta, steps, limitations: [...meta.limitations, ...base.limitations] });
  }
}

/** Adaptadores nombrados (FalabellaGuide, RipleyGuide, ParisGuide) sobre datos JSON. */
export class GuideRegistry {
  private readonly generic = new GenericRetailGuide();
  private readonly adapters: GuideAdapter[];

  constructor() {
    const FalabellaGuide = new OverrideGuide('falabella', this.generic, ['falabella']);
    const RipleyGuide = new OverrideGuide('ripley', this.generic, ['ripley']);
    const ParisGuide = new OverrideGuide('paris', this.generic, ['paris']);
    const VitrinaGuide = new OverrideGuide('vitrina', this.generic, ['demo-vitrina', 'demo-austral', 'demo-mercado']);
    this.adapters = [FalabellaGuide, RipleyGuide, ParisGuide, VitrinaGuide];
  }

  list(): GuideSummary[] {
    return [...this.adapters, this.generic].map((a) => {
      const g = a.build();
      return {
        retailerId: g.retailerId,
        retailerName: g.retailerName,
        allowedDomains: g.allowedDomains,
        lastReviewedAt: g.lastReviewedAt,
        verifiedSteps: g.steps.filter((s) => s.verificationStatus === 'verified_public').length,
        totalSteps: g.steps.length,
      };
    });
  }

  /** Guía específica si existe; si no, la general. */
  get(retailerId: string): { guide: RetailGuide; specific: boolean } {
    const a = this.adapters.find((x) => x.retailerId === retailerId || x.matchesMerchant(retailerId));
    return a ? { guide: a.build(), specific: true } : { guide: this.generic.build(), specific: false };
  }
}
