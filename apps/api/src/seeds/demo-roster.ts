/**
 * Canonical DEMO roster for manual + automated E2E testing.
 * All phones are in the Indian reserved test range +919999900000–+919999900099 (Req 63.5).
 * Display names use `[DEMO] — NOT REAL` (Req 63.5). Never seed real government IDs (Req 63.6).
 * Default discovery geography: Sircilla (Rajanna Sircilla), Telangana.
 */

import {
  DEMO_ARTISTS_EXTRA_PROFILE,
  type ArtistsExtraProfile,
} from '../catalog/artists-profile';
import {
  DEMO_AMBULANCE_EXTRA_PROFILE,
  type AmbulanceExtraProfile,
} from '../catalog/ambulance-profile';
import {
  DEMO_CAR_DRIVER_EXTRA_PROFILE,
  type CarDriverExtraProfile,
} from '../catalog/car-driver-profile';
import {
  DEMO_CLEANING_EXTRA_PROFILE,
  type CleaningExtraProfile,
} from '../catalog/cleaning-profile';
import {
  DEMO_ELECTRICAL_EXTRA_PROFILE,
  type ElectricalExtraProfile,
} from '../catalog/electrical-profile';
import {
  DEMO_HOSPITAL_GREENFIELD_PROFILE,
  DEMO_HOSPITAL_LOTUS_PROFILE,
  type HospitalExtraProfile,
} from '../catalog/hospital-profile';
import {
  DEMO_INTERIOR_DESIGNERS_EXTRA_PROFILE,
  type InteriorDesignersExtraProfile,
} from '../catalog/interior-designers-profile';
import {
  DEMO_PHOTOGRAPHERS_EXTRA_PROFILE,
  type PhotographersExtraProfile,
} from '../catalog/photographers-profile';
import {
  DEMO_PLUMBING_EXTRA_PROFILE,
  type PlumbingExtraProfile,
} from '../catalog/plumbing-profile';

export const DEMO_NOT_REAL_PREFIX = '[DEMO] — NOT REAL';

export const DEMO_PHONE_RANGE = {
  min: '+919999900000',
  max: '+919999900099',
} as const;

/** Sircilla town centre — covered by demo service-area polygons (~18.38°N, 78.83°E). */
export const SIRCILLA_DEMO_POINT = { lat: 18.38, lng: 78.83 } as const;

/** @deprecated Use SIRCILLA_DEMO_POINT — kept for older imports during migration. */
export const HYDERABAD_DEMO_POINT = SIRCILLA_DEMO_POINT;

export type DemoFlowKind =
  /** Home services: browse → lead/quote → partner accept → chat → booking → pay/confirm */
  | 'lead_booking'
  /** Drivers / ambulance: show contact → customer calls → partner accept → booking confirmed */
  | 'contact_then_booking'
  /** Hospital directory: query/contact only; OPD booking deferred */
  | 'directory_query'
  /** Legacy quote-heavy discovery (prefer contact_then_booking). */
  | 'quote_contact';

export type DemoCustomer = {
  phoneE164: string;
  fullName: string;
  notes: string;
};

export type DemoPartnerListing = {
  phoneE164: string;
  displayName: string;
  categorySlug:
    | 'electrical'
    | 'plumbing'
    | 'cleaning'
    | 'car_drivers'
    | 'ambulance'
    | 'hospital'
    | 'paint_artists'
    | 'photographers'
    | 'interior_designers';
  title: string;
  pricingModel: string;
  pricingLabel: string;
  subcategory?: string | null;
  /** Number shown to customer for tap-to-call style flows (demo only). */
  publicContactE164: string;
  offeredContactMethods: string[];
  flowKind: DemoFlowKind;
  /** Closed WGS84 ring covering Sircilla / nearby area. */
  polygonWkt: string;
  notes: string;
  /** Category-specific profile JSON for `service_listings.extra_profile`. */
  extraProfile?:
    | Record<string, unknown>
    | ElectricalExtraProfile
    | PlumbingExtraProfile
    | CleaningExtraProfile
    | CarDriverExtraProfile
    | AmbulanceExtraProfile
    | HospitalExtraProfile
    | ArtistsExtraProfile
    | PhotographersExtraProfile
    | InteriorDesignersExtraProfile;
};

export const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  {
    phoneE164: '+919999900001',
    fullName: `${DEMO_NOT_REAL_PREFIX} Customer A`,
    notes: 'Primary E2E customer — home services + booking confirm',
  },
  {
    phoneE164: '+919999900002',
    fullName: `${DEMO_NOT_REAL_PREFIX} Customer B`,
    notes: 'Driver / ambulance contact-then-booking flows',
  },
  {
    phoneE164: '+919999900003',
    fullName: `${DEMO_NOT_REAL_PREFIX} Customer C`,
    notes: 'Hospital directory query + support chat',
  },
];

/** Partner with no published listing — negative search/control case. */
export const DEMO_UNLISTED_PARTNER = {
  phoneE164: '+919999900013',
  displayName: `${DEMO_NOT_REAL_PREFIX} Unlisted Partner`,
} as const;

/** Rough bounding box around Sircilla town. */
const SIR_POLY =
  'SRID=4326;POLYGON((78.70 18.28, 78.95 18.28, 78.95 18.48, 78.70 18.48, 78.70 18.28))';
/** Slightly east-shifted coverage (toward Vemulawada side). */
const SIR_POLY_EAST =
  'SRID=4326;POLYGON((78.78 18.30, 79.00 18.30, 79.00 18.46, 78.78 18.46, 78.78 18.30))';

export const DEMO_PARTNER_LISTINGS: readonly DemoPartnerListing[] = [
  {
    phoneE164: '+919999900011',
    displayName: `${DEMO_NOT_REAL_PREFIX} Spark Electricals`,
    categorySlug: 'electrical',
    title: `${DEMO_NOT_REAL_PREFIX} Electrical — Sircilla`,
    pricingModel: 'quote-required',
    pricingLabel: 'Visit fee from ₹199 (demo)',
    publicContactE164: '+919999900011',
    offeredContactMethods: ['call', 'callback', 'chat'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY,
    notes:
      'Contact-first Direct Call; dial alone does not CONFIRMED. Lead/quote/booking secondary.',
    extraProfile: DEMO_ELECTRICAL_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900012',
    displayName: `${DEMO_NOT_REAL_PREFIX} Flow Plumbing`,
    categorySlug: 'plumbing',
    title: `${DEMO_NOT_REAL_PREFIX} Plumbing — Sircilla`,
    pricingModel: 'quote-required',
    pricingLabel: 'Visit fee from ₹149 (demo)',
    publicContactE164: '+919999900012',
    offeredContactMethods: ['call', 'callback', 'chat'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY_EAST,
    notes:
      'Contact-first Direct Call; dial alone does not CONFIRMED. Complaint refund/dispute SLA on policy.',
    extraProfile: DEMO_PLUMBING_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900014',
    displayName: `${DEMO_NOT_REAL_PREFIX} BrightClean Home Care`,
    categorySlug: 'cleaning',
    title: `${DEMO_NOT_REAL_PREFIX} Cleaning — Sircilla`,
    pricingModel: 'fixed-price',
    pricingLabel: 'From ₹999 (demo)',
    subcategory: 'house_cleaning',
    publicContactE164: '+919999900014',
    offeredContactMethods: ['call', 'callback', 'chat'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY,
    notes:
      'Contact-first Direct Call. House/AC/purifier subcategories; before/after media needs permission.',
    extraProfile: DEMO_CLEANING_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900021',
    displayName: `${DEMO_NOT_REAL_PREFIX} CityDrive Partners`,
    categorySlug: 'car_drivers',
    title: `${DEMO_NOT_REAL_PREFIX} Car Driver — Sircilla`,
    pricingModel: 'hourly',
    pricingLabel: 'Driver only · from ₹199/hr (demo)',
    publicContactE164: '+919999900021',
    offeredContactMethods: ['call', 'callback'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY,
    notes:
      'Contact-first Direct Call; dial alone does not CONFIRMED. Live GPS HELD.',
    extraProfile: DEMO_CAR_DRIVER_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900031',
    displayName: `${DEMO_NOT_REAL_PREFIX} Lifeline Ambulance Co`,
    categorySlug: 'ambulance',
    title: `${DEMO_NOT_REAL_PREFIX} Ambulance — Sircilla`,
    pricingModel: 'contact-only',
    pricingLabel: 'Direct Call first (demo)',
    publicContactE164: '+919999900031',
    offeredContactMethods: ['call', 'callback'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY_EAST,
    notes:
      'Show 112/108 + private demo dispatch number. Direct Call first; dial alone does not CONFIRMED. In-app confirm → booking. Do not fake bed/dispatch ETA.',
    extraProfile: DEMO_AMBULANCE_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900041',
    displayName: `${DEMO_NOT_REAL_PREFIX} Lotus Multispeciality Hospital`,
    categorySlug: 'hospital',
    title: `${DEMO_NOT_REAL_PREFIX} Lotus Hospital — Sircilla Main (demo)`,
    pricingModel: 'informational-listing',
    pricingLabel: 'Facility info / enquiry',
    publicContactE164: '+919999900041',
    offeredContactMethods: ['call'],
    flowKind: 'directory_query',
    polygonWkt: SIR_POLY,
    notes:
      'Informational only: specialties + facility services + static beds. Support dial without contact-case. Optional appointment enquiry. No contact-first pending confirmation. No live beds/ICU claims.',
    extraProfile: DEMO_HOSPITAL_LOTUS_PROFILE,
  },
  {
    phoneE164: '+919999900042',
    displayName: `${DEMO_NOT_REAL_PREFIX} Greenfield Clinic & Hospital`,
    categorySlug: 'hospital',
    title: `${DEMO_NOT_REAL_PREFIX} Greenfield Hospital — Vemulawada Road (demo)`,
    pricingModel: 'informational-listing',
    pricingLabel: 'Facility info / enquiry',
    publicContactE164: '+919999900042',
    offeredContactMethods: ['call'],
    flowKind: 'directory_query',
    polygonWkt: SIR_POLY_EAST,
    notes:
      'Informational hospital listing; support dial + enquiry only — no contact-first contact case',
    extraProfile: DEMO_HOSPITAL_GREENFIELD_PROFILE,
  },
  {
    phoneE164: '+919999900051',
    displayName: `${DEMO_NOT_REAL_PREFIX} ColourCraft Paint Artists`,
    categorySlug: 'paint_artists',
    title: `${DEMO_NOT_REAL_PREFIX} Paint Artists — Sircilla`,
    pricingModel: 'quote-required',
    pricingLabel: 'Direct Call · quote on request',
    publicContactE164: '+919999900051',
    offeredContactMethods: ['call', 'callback', 'chat'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY,
    notes:
      'Contact-first Direct Call; dial alone does not CONFIRMED. Quote/booking secondary; atomic paint equipment reservation on booking',
    extraProfile: DEMO_ARTISTS_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900061',
    displayName: `${DEMO_NOT_REAL_PREFIX} Frame & Focus Photographers`,
    categorySlug: 'photographers',
    title: `${DEMO_NOT_REAL_PREFIX} Photographers — Sircilla`,
    pricingModel: 'contact-only',
    pricingLabel: 'Direct Call first (demo)',
    publicContactE164: '+919999900061',
    offeredContactMethods: ['call', 'callback'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY_EAST,
    notes:
      'Contact-first like car drivers / ambulance: Direct Call primary, Request Callback secondary; dial alone does not CONFIRMED.',
    extraProfile: DEMO_PHOTOGRAPHERS_EXTRA_PROFILE,
  },
  {
    phoneE164: '+919999900071',
    displayName: `${DEMO_NOT_REAL_PREFIX} Nest & Form Interiors`,
    categorySlug: 'interior_designers',
    title: `${DEMO_NOT_REAL_PREFIX} Interior Designers — Sircilla`,
    pricingModel: 'contact-only',
    pricingLabel: 'Direct Call first (demo)',
    publicContactE164: '+919999900071',
    offeredContactMethods: ['call', 'callback', 'chat'],
    flowKind: 'contact_then_booking',
    polygonWkt: SIR_POLY,
    notes:
      'Contact-first like other services: Direct Call primary, Request Callback secondary; dial alone does not CONFIRMED.',
    extraProfile: DEMO_INTERIOR_DESIGNERS_EXTRA_PROFILE,
  },
];

export function phoneInDemoRange(phoneE164: string): boolean {
  return phoneE164 >= DEMO_PHONE_RANGE.min && phoneE164 <= DEMO_PHONE_RANGE.max;
}

export function demoListingsByFlow(kind: DemoFlowKind): DemoPartnerListing[] {
  return DEMO_PARTNER_LISTINGS.filter((item) => item.flowKind === kind);
}
