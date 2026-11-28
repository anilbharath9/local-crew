/**
 * Photographers partner profile on `service_listings.extra_profile` (Req 38A).
 * Contact-first Direct Call / Request Callback like car drivers & ambulance (Req 6.4).
 */

export type PhotographerOfferType = 'photographer_only' | 'photo_video_package';

export type PhotographersExtraProfile = {
  offerType: PhotographerOfferType;
  specialties: string[];
  portfolioSummary: string;
  crewCount: number;
  equipmentOnHand: string[];
  travelLimitsKm: number;
  languages: string[];
  experienceYears: number;
  serviceArea: string;
  startingPackageInr: number;
  deliveryTurnaroundDays: number;
  cancellationTerms: string;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export function isPhotographersExtraProfile(
  value: unknown,
): value is PhotographersExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    (p.offerType === 'photographer_only' || p.offerType === 'photo_video_package') &&
    Array.isArray(p.specialties) &&
    typeof p.businessPhoneE164 === 'string' &&
    typeof p.portfolioSummary === 'string'
  );
}

export const DEMO_PHOTOGRAPHERS_EXTRA_PROFILE: PhotographersExtraProfile = {
  offerType: 'photo_video_package',
  specialties: ['wedding', 'engagement', 'birthday', 'event_coverage', 'portrait'],
  portfolioSummary: '[DEMO] — NOT REAL Sircilla wedding & event photography portfolio stub',
  crewCount: 2,
  equipmentOnHand: ['mirrorless_kit', 'lighting_stand', 'gimbal'],
  travelLimitsKm: 60,
  languages: ['te', 'hi', 'en'],
  experienceYears: 5,
  serviceArea: 'Sircilla + Rajanna Sircilla + nearby towns',
  startingPackageInr: 7999,
  deliveryTurnaroundDays: 14,
  cancellationTerms: '[DEMO] 40% deposit non-refundable within 7 days of event',
  businessPhoneE164: '+919999900061',
};

export const PHOTOGRAPHERS_CATEGORY_SLUG = 'photographers' as const;
