/**
 * Electrical Works partner profile shape stored on `service_listings.extra_profile` (Req 32.4).
 * All DEMO values must be invented — never real licenses or government IDs (Req 63.5 / 63.6).
 */

export type ElectricalExtraProfile = {
  skills: string[];
  /** Competency evidence label only — no real license numbers in DEMO. */
  licenseOrCompetencyEvidence: string;
  experienceYears: number;
  staffCount: number;
  operatingArea: string;
  visitFeeInr: number;
  emergencyAvailability: boolean;
  outOfHoursAvailability: boolean;
  safetyEquipmentDeclaration: string[];
  installationAndWarrantyPolicy: string;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export const ELECTRICAL_EXTRA_PROFILE_KEYS = [
  'skills',
  'licenseOrCompetencyEvidence',
  'experienceYears',
  'staffCount',
  'operatingArea',
  'visitFeeInr',
  'emergencyAvailability',
  'outOfHoursAvailability',
  'safetyEquipmentDeclaration',
  'installationAndWarrantyPolicy',
  'businessPhoneE164',
] as const;

export function isElectricalExtraProfile(
  value: unknown,
): value is ElectricalExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Record<string, unknown>;
  return (
    Array.isArray(profile.skills) &&
    typeof profile.licenseOrCompetencyEvidence === 'string' &&
    typeof profile.experienceYears === 'number' &&
    typeof profile.staffCount === 'number' &&
    typeof profile.operatingArea === 'string' &&
    typeof profile.visitFeeInr === 'number' &&
    typeof profile.emergencyAvailability === 'boolean' &&
    typeof profile.outOfHoursAvailability === 'boolean' &&
    Array.isArray(profile.safetyEquipmentDeclaration) &&
    typeof profile.installationAndWarrantyPolicy === 'string' &&
    typeof profile.businessPhoneE164 === 'string'
  );
}

/** DEMO-only invented profile for Spark Electricals in Sircilla. */
export const DEMO_ELECTRICAL_EXTRA_PROFILE: ElectricalExtraProfile = {
  skills: [
    'house_wiring',
    'switchboard_repair',
    'fan_light_fitting',
    'inverter_ups',
    'mcb_panel',
  ],
  licenseOrCompetencyEvidence:
    '[DEMO] — NOT REAL competency certificate on file (Sircilla municipal trade stub)',
  experienceYears: 8,
  staffCount: 2,
  operatingArea: 'Sircilla town + nearby mandals (Rajanna Sircilla)',
  visitFeeInr: 199,
  emergencyAvailability: true,
  outOfHoursAvailability: true,
  safetyEquipmentDeclaration: [
    'insulated_gloves',
    'voltage_tester',
    'ladder_with_stabilizer',
    'mcb_isolation_practice',
  ],
  installationAndWarrantyPolicy:
    '[DEMO] — NOT REAL: 30-day workmanship warranty on fittings; parts warranty per manufacturer.',
  businessPhoneE164: '+919999900011',
};
