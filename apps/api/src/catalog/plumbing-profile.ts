/**
 * Plumbing Works partner profile shape stored on `service_listings.extra_profile` (Req 33.3).
 * All DEMO values must be invented — never real licenses or government IDs (Req 63.5 / 63.6).
 */

export type PlumbingExtraProfile = {
  specialties: string[];
  crewCount: number;
  tools: string[];
  materialsHandling: string;
  estimatedVisitFeeInr: number;
  warrantyPeriodDays: number;
  workZones: string[];
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export function isPlumbingExtraProfile(value: unknown): value is PlumbingExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Record<string, unknown>;
  return (
    Array.isArray(profile.specialties) &&
    typeof profile.crewCount === 'number' &&
    Array.isArray(profile.tools) &&
    typeof profile.materialsHandling === 'string' &&
    typeof profile.estimatedVisitFeeInr === 'number' &&
    typeof profile.warrantyPeriodDays === 'number' &&
    Array.isArray(profile.workZones) &&
    typeof profile.businessPhoneE164 === 'string'
  );
}

/** DEMO-only invented profile for Flow Plumbing in Sircilla. */
export const DEMO_PLUMBING_EXTRA_PROFILE: PlumbingExtraProfile = {
  specialties: [
    'leak_repair',
    'drain_blockage',
    'tap_mixer_fitting',
    'bathroom_fitting',
    'water_tank_pipeline',
  ],
  crewCount: 2,
  tools: [
    'pipe_wrench_set',
    'drain_snake',
    'pressure_tester',
    'pvc_cutter',
    'sealant_kit',
  ],
  materialsHandling:
    '[DEMO] — NOT REAL: Partner can source common PVC fittings; customer-supplied specialty fixtures accepted with prior note.',
  estimatedVisitFeeInr: 149,
  warrantyPeriodDays: 15,
  workZones: [
    'Sircilla town',
    'Vemulawada road corridor',
    'Nearby Rajanna Sircilla mandals',
  ],
  businessPhoneE164: '+919999900012',
};

/** Refund / dispute SLA for plumbing complaints (Req 33.4) — stored on category policy. */
export const PLUMBING_COMPLAINT_SLA = {
  refundResponseHours: 48,
  disputeFirstResponseHours: 24,
  disputeResolutionTargetDays: 7,
  channels: ['in_app', 'support_chat'],
  notes:
    '[DEMO] Plumbing complaint refund/dispute workstream SLA for Admin CRM (Req 33.4).',
} as const;

export const PLUMBING_CANCELLATION_POLICY = {
  customerFreeCancelHoursBeforeVisit: 2,
  partnerNoShowRefundEligible: true,
  visitFeeRefundableIfNotStarted: true,
} as const;
