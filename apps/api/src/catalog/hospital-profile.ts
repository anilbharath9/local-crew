/**
 * Hospital Discovery profile fields (Req 37.3, 37.6, 37.8).
 * Informational listing only — no contact-first pending-confirmation lifecycle.
 */

export type HospitalExtraProfile = {
  /** Static facility capacity — never live availability. */
  totalBeds: number;
  specialties: string[];
  visitingHours: string;
  facilityServices: string[];
  emergencySupportContactE164: string;
  emergencyQueryGuidance: string;
};

/** Public branch summary for search/detail (Req 37.4). */
export type HospitalBranchSummary = {
  id: string;
  name: string;
  addressLine1: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contactE164: string | null;
  /** Static capacity only — never live beds. */
  totalBeds: number | null;
};

export const HOSPITAL_BLOCKED_LIVE_CLAIM_KEYS = [
  'available_beds_live',
  'icu_available',
  'best_hospital_claim',
  'emergency_admission_assurance',
] as const;

export const HOSPITAL_BLOCKED_LIVE_CLAIM_CAMEL_KEYS = [
  'availableBedsLive',
  'icuAvailable',
  'bestHospitalClaim',
  'emergencyAdmissionAssurance',
] as const;

export function stripHospitalLiveClaims<T extends Record<string, unknown>>(
  payload: T,
): T {
  const next = { ...payload };
  for (const key of HOSPITAL_BLOCKED_LIVE_CLAIM_KEYS) {
    delete next[key];
  }
  for (const key of HOSPITAL_BLOCKED_LIVE_CLAIM_CAMEL_KEYS) {
    delete next[key];
  }
  return next;
}

/** True when payload still contains any blocked live hospital claim key. */
export function hospitalPayloadHasLiveClaims(payload: Record<string, unknown>): boolean {
  for (const key of HOSPITAL_BLOCKED_LIVE_CLAIM_KEYS) {
    if (key in payload && payload[key] !== undefined) return true;
  }
  for (const key of HOSPITAL_BLOCKED_LIVE_CLAIM_CAMEL_KEYS) {
    if (key in payload && payload[key] !== undefined) return true;
  }
  return false;
}

/**
 * Search serializer for hospital `extra_profile` — allow-list only.
 * Live bed / ICU / best-hospital claims never appear (Req 37.3).
 */
export function toHospitalSearchExtraProfile(
  profile: Record<string, unknown>,
): Record<string, unknown> {
  const safe = stripHospitalLiveClaims({ ...profile });
  return {
    totalBeds: typeof safe.totalBeds === 'number' ? safe.totalBeds : null,
    specialties: Array.isArray(safe.specialties) ? safe.specialties : [],
    visitingHours: typeof safe.visitingHours === 'string' ? safe.visitingHours : null,
    facilityServices: Array.isArray(safe.facilityServices) ? safe.facilityServices : [],
    emergencySupportContactE164:
      typeof safe.emergencySupportContactE164 === 'string'
        ? safe.emergencySupportContactE164
        : null,
    emergencyQueryGuidance:
      typeof safe.emergencyQueryGuidance === 'string' ? safe.emergencyQueryGuidance : null,
    informationalListingOnly: true,
  };
}

export function isHospitalExtraProfile(value: unknown): value is HospitalExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return typeof p.totalBeds === 'number' && Array.isArray(p.specialties);
}

export const DEMO_HOSPITAL_LOTUS_PROFILE: HospitalExtraProfile = {
  totalBeds: 120,
  specialties: ['general_medicine', 'orthopedics', 'pediatrics'],
  visitingHours: '10:00–13:00, 16:00–19:00 IST',
  facilityServices: ['pharmacy', 'diagnostics', 'emergency_desk'],
  emergencySupportContactE164: '+919999900041',
  emergencyQueryGuidance:
    'For emergencies call 112/108 or the hospital support desk. Local Crew does not show live bed or ICU availability.',
};

export const DEMO_HOSPITAL_GREENFIELD_PROFILE: HospitalExtraProfile = {
  totalBeds: 60,
  specialties: ['general_medicine', 'gynecology', 'ent'],
  visitingHours: '09:00–12:00, 17:00–20:00 IST',
  facilityServices: ['pharmacy', 'opd_enquiry'],
  emergencySupportContactE164: '+919999900042',
  emergencyQueryGuidance:
    'Contact hospital support for emergency queries. No live beds/ICU claims are provided.',
};
