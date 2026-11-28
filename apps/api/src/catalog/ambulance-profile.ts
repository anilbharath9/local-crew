/**
 * Ambulance Directory operator profile on `service_listings.extra_profile` (Req 36.9).
 */

export type AmbulanceExtraProfile = {
  operatorRegistration: string;
  vehicleDocumentsOnFile: boolean;
  insuranceOnFile: boolean;
  serviceTypes: string[];
  equipmentCapabilities: string[];
  staffedConfiguration: 'staffed' | 'unstaffed';
  crewCertifications: string[];
  serviceRadiusKm: number;
  operatingHours: string;
  dispatchPhoneE164: string;
  verifiedLastUpdate: string;
  cityOrRegion: string;
  /** Unconfirmed marketing claims — must stay null / unverified in serializers (Req 36.5). */
  availableNowClaims: null;
  icuCapabilityClaims: null;
  doctorOnboardClaims: null;
};

export function isAmbulanceExtraProfile(value: unknown): value is AmbulanceExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.operatorRegistration === 'string' &&
    typeof p.dispatchPhoneE164 === 'string' &&
    Array.isArray(p.serviceTypes) &&
    p.availableNowClaims === null &&
    p.icuCapabilityClaims === null &&
    p.doctorOnboardClaims === null
  );
}

export const DEMO_AMBULANCE_EXTRA_PROFILE: AmbulanceExtraProfile = {
  operatorRegistration: '[DEMO] — NOT REAL fleet reg stub Sircilla',
  vehicleDocumentsOnFile: true,
  insuranceOnFile: true,
  serviceTypes: ['bls', 'patient_transfer', 'non_emergency'],
  equipmentCapabilities: ['oxygen', 'stretcher', 'wheelchair_access'],
  staffedConfiguration: 'staffed',
  crewCertifications: ['[DEMO] first-aid stub', '[DEMO] BLS attendant stub'],
  serviceRadiusKm: 40,
  operatingHours: '24x7 contact desk (availability confirmed by call only)',
  dispatchPhoneE164: '+919999900031',
  verifiedLastUpdate: '2026-01-15T00:00:00.000Z',
  cityOrRegion: 'Sircilla, Rajanna Sircilla, Telangana',
  availableNowClaims: null,
  icuCapabilityClaims: null,
  doctorOnboardClaims: null,
};

export const AMBULANCE_EMERGENCY_NUMBERS = {
  national: '112',
  regional: '108',
} as const;
