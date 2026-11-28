/**
 * Interior Designers partner profile on `service_listings.extra_profile` (Req 38B).
 * Contact-first Direct Call / Request Callback like other non-hospital categories (Req 6.4).
 */

export type InteriorDesignerOfferType = 'consultation_only' | 'design_and_execution';

export type InteriorDesignersExtraProfile = {
  offerType: InteriorDesignerOfferType;
  specialties: string[];
  portfolioSummary: string;
  crewCount: number;
  styleTags: string[];
  travelLimitsKm: number;
  languages: string[];
  experienceYears: number;
  serviceArea: string;
  startingConsultationInr: number;
  typicalProjectWeeks: number;
  cancellationTerms: string;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export function isInteriorDesignersExtraProfile(
  value: unknown,
): value is InteriorDesignersExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    (p.offerType === 'consultation_only' || p.offerType === 'design_and_execution') &&
    Array.isArray(p.specialties) &&
    typeof p.businessPhoneE164 === 'string' &&
    typeof p.portfolioSummary === 'string'
  );
}

export const DEMO_INTERIOR_DESIGNERS_EXTRA_PROFILE: InteriorDesignersExtraProfile = {
  offerType: 'design_and_execution',
  specialties: ['2bhk_apartment', 'living_room', 'kitchen', 'bedroom', 'office_cabin'],
  portfolioSummary: '[DEMO] — NOT REAL Sircilla home & shop interior design portfolio stub',
  crewCount: 2,
  styleTags: ['modern', 'minimal', 'traditional_telangana'],
  travelLimitsKm: 45,
  languages: ['te', 'hi', 'en'],
  experienceYears: 7,
  serviceArea: 'Sircilla town + nearby Rajanna Sircilla mandals',
  startingConsultationInr: 999,
  typicalProjectWeeks: 6,
  cancellationTerms: '[DEMO] Consultation fee non-refundable after site visit',
  businessPhoneE164: '+919999900071',
};

export const INTERIOR_DESIGNERS_CATEGORY_SLUG = 'interior_designers' as const;
