/**
 * Paint Artists partner profile on `service_listings.extra_profile` (Req 38).
 * Slug: `paint_artists`. DEMO values only — never real PII (Req 63.5 / 63.6).
 */

import * as crypto from 'crypto';

export type ArtistsExtraProfile = {
  portfolioSummary: string;
  crewRosterSize: number;
  /** Paint tools / shared equipment reserved atomically on booking (Req 38.3). */
  instrumentsOrEquipment: string[];
  travelLimitsKm: number;
  setupTimeMinutes: number;
  performanceLengthMinutes: number;
  riderRequirements: string;
  packageInclusions: string[];
  mediaRightsConsentRequired: boolean;
  quoteExpiryHours: number;
  cancellationTerms: string;
  /** Business-approved Direct Call number (contact-first; never users.phone). */
  businessPhoneE164: string;
  paintSpecialties: string[];
};

export function isArtistsExtraProfile(value: unknown): value is ArtistsExtraProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.portfolioSummary === 'string' &&
    Array.isArray(p.instrumentsOrEquipment) &&
    typeof p.crewRosterSize === 'number' &&
    typeof p.businessPhoneE164 === 'string'
  );
}

/** DEMO Paint Artists listing for Sircilla. */
export const DEMO_ARTISTS_EXTRA_PROFILE: ArtistsExtraProfile = {
  portfolioSummary: '[DEMO] — NOT REAL interior / exterior paint crew portfolio stub (Sircilla)',
  crewRosterSize: 3,
  instrumentsOrEquipment: ['spray_gun', 'ladder_set', 'drop_cloths', 'roller_kits'],
  travelLimitsKm: 40,
  setupTimeMinutes: 45,
  performanceLengthMinutes: 480,
  riderRequirements: '[DEMO] Water access + covered storage for paint',
  packageInclusions: ['surface_prep', 'primer_coat', 'two_finish_coats', 'basic_cleanup'],
  mediaRightsConsentRequired: true,
  quoteExpiryHours: 72,
  cancellationTerms: '[DEMO] 30% deposit non-refundable within 48h of start',
  businessPhoneE164: '+919999900051',
  paintSpecialties: ['interior_walls', 'exterior_walls', 'texture_finish', 'wood_enamel'],
};

/**
 * Deterministic UUID for paint equipment scoped to a listing (Req 38.3).
 */
export function artistEquipmentResourceId(listingId: string, equipmentKey: string): string {
  const normalized = equipmentKey.trim().toLowerCase();
  const hash = crypto
    .createHash('sha1')
    .update(`localcrew:paint-artist-equipment:${listingId}:${normalized}`)
    .digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function resolveArtistEquipmentIds(opts: {
  listingId?: string | null;
  explicitIds?: string[] | null;
  equipmentKeys?: string[] | null;
}): string[] {
  const explicit = [...new Set((opts.explicitIds ?? []).filter(Boolean))];
  if (explicit.length > 0) return explicit;
  if (!opts.listingId) return [];
  const keys = [
    ...new Set((opts.equipmentKeys ?? []).filter((k) => typeof k === 'string' && k.trim())),
  ];
  return keys.map((key) => artistEquipmentResourceId(opts.listingId!, key));
}

/** Canonical category slug for Paint Artists. */
export const PAINT_ARTISTS_CATEGORY_SLUG = 'paint_artists' as const;
