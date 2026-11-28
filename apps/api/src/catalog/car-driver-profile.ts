/**
 * Car Driver Services partner profile on `service_listings.extra_profile` (Req 35.6).
 * License numbers: last digits only for display — never full IDs in DEMO (Req 63.6).
 */

export type CarDriverExtraProfile = {
  offerType: 'driver_only' | 'vehicle_included';
  licenseLastDigits: string;
  issuingAuthority: string;
  licenseClassEndorsements: string[];
  licenseExpiry: string;
  permittedVehicleTypes: string[];
  transmissionProficiency: Array<'manual' | 'automatic'>;
  languages: string[];
  experienceYears: number;
  serviceArea: string;
  hourlyRateInr: number;
  dayRateInr: number;
  breaksPolicy: string;
  travelConstraints: string;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
};

export function isCarDriverExtraProfile(value: unknown): value is CarDriverExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    (p.offerType === 'driver_only' || p.offerType === 'vehicle_included') &&
    typeof p.licenseLastDigits === 'string' &&
    Array.isArray(p.permittedVehicleTypes) &&
    Array.isArray(p.languages) &&
    typeof p.businessPhoneE164 === 'string'
  );
}

/**
 * License / vehicle-class compatibility for search (Req 35.5).
 * When a vehicle class is requested, empty or missing `permittedVehicleTypes` fails closed
 * (driver is excluded) — never treat "unknown license types" as compatible with all classes.
 */
export function driverMatchesRequestedVehicleClass(
  permittedVehicleTypes: unknown,
  requestedVehicleClass: string | null | undefined,
): boolean {
  const requested = requestedVehicleClass?.trim().toLowerCase();
  if (!requested) return true;

  const permitted = Array.isArray(permittedVehicleTypes)
    ? permittedVehicleTypes
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().toLowerCase())
    : [];

  if (permitted.length === 0) return false;
  return permitted.includes(requested);
}

export const DEMO_CAR_DRIVER_EXTRA_PROFILE: CarDriverExtraProfile = {
  offerType: 'driver_only',
  licenseLastDigits: '4321',
  issuingAuthority: '[DEMO] — NOT REAL RTA Sircilla stub',
  licenseClassEndorsements: ['LMV', 'MCWG'],
  licenseExpiry: '2028-12-31',
  permittedVehicleTypes: ['hatchback', 'sedan', 'suv', 'mpv'],
  transmissionProficiency: ['manual', 'automatic'],
  languages: ['te', 'hi', 'en'],
  experienceYears: 6,
  serviceArea: 'Sircilla + Rajanna Sircilla mandals',
  hourlyRateInr: 199,
  dayRateInr: 1499,
  breaksPolicy: '[DEMO] 30 min break after 4 hours continuous driving',
  travelConstraints: '[DEMO] Outstation overnight requires prior confirm',
  businessPhoneE164: '+919999900021',
};
