/**
 * Cleaning & Appliance Care partner profile on `service_listings.extra_profile` (Req 34.6).
 * DEMO values only — never real PII (Req 63.5 / 63.6).
 */

export type CleaningPartnerModel = 'agency' | 'technician_team' | 'individual_specialist';

export type CleaningExtraProfile = {
  partnerModel: CleaningPartnerModel;
  specialties: string[];
  supplyAndEquipmentChecklist: string[];
  crewCount: number;
  supervisorCount: number;
  travelTimeMinutesTypical: number;
  beforeAfterMediaSupported: boolean;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export function isCleaningExtraProfile(value: unknown): value is CleaningExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.partnerModel === 'string' &&
    Array.isArray(p.specialties) &&
    Array.isArray(p.supplyAndEquipmentChecklist) &&
    typeof p.crewCount === 'number' &&
    typeof p.supervisorCount === 'number' &&
    typeof p.travelTimeMinutesTypical === 'number' &&
    typeof p.beforeAfterMediaSupported === 'boolean' &&
    typeof p.businessPhoneE164 === 'string'
  );
}

export const DEMO_CLEANING_EXTRA_PROFILE: CleaningExtraProfile = {
  partnerModel: 'agency',
  specialties: ['house_cleaning', 'ac_service', 'water_purifier'],
  supplyAndEquipmentChecklist: [
    'eco_detergents',
    'vacuum',
    'ac_coil_brush',
    'tds_meter',
    'ladder',
  ],
  crewCount: 4,
  supervisorCount: 1,
  travelTimeMinutesTypical: 25,
  beforeAfterMediaSupported: true,
  businessPhoneE164: '+919999900014',
};

export const CLEANING_SUBCATEGORY_SLUGS = [
  'house_cleaning',
  'ac_service',
  'water_purifier',
] as const;

export type CleaningSubcategorySlug = (typeof CLEANING_SUBCATEGORY_SLUGS)[number];
