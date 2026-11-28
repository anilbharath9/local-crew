import { describe, expect, it } from 'vitest';
import {
  DEMO_CUSTOMERS,
  DEMO_PARTNER_LISTINGS,
  DEMO_UNLISTED_PARTNER,
  demoListingsByFlow,
  phoneInDemoRange,
} from '../src/seeds/demo-roster';

const REQUIRED_CATEGORY_SLUGS = [
  'electrical',
  'plumbing',
  'cleaning',
  'car_drivers',
  'ambulance',
  'hospital',
  'paint_artists',
  'photographers',
  'interior_designers',
] as const;

describe('DEMO E2E roster (testing fixture)', () => {
  it('keeps every demo phone inside the reserved test range', () => {
    for (const customer of DEMO_CUSTOMERS) {
      expect(phoneInDemoRange(customer.phoneE164)).toBe(true);
    }
    for (const listing of DEMO_PARTNER_LISTINGS) {
      expect(phoneInDemoRange(listing.phoneE164)).toBe(true);
      expect(phoneInDemoRange(listing.publicContactE164)).toBe(true);
    }
    expect(phoneInDemoRange(DEMO_UNLISTED_PARTNER.phoneE164)).toBe(true);
  });

  it('covers all service categories with at least one published listing', () => {
    const slugs = new Set(DEMO_PARTNER_LISTINGS.map((item) => item.categorySlug));
    for (const slug of REQUIRED_CATEGORY_SLUGS) {
      expect(slugs.has(slug)).toBe(true);
    }
  });

  it('defines contact-then-booking partners for driver, ambulance, photographers, interior designers', () => {
    const contactFlows = demoListingsByFlow('contact_then_booking');
    expect(contactFlows.some((item) => item.categorySlug === 'car_drivers')).toBe(true);
    expect(contactFlows.some((item) => item.categorySlug === 'ambulance')).toBe(true);
    expect(contactFlows.some((item) => item.categorySlug === 'photographers')).toBe(true);
    expect(contactFlows.some((item) => item.categorySlug === 'interior_designers')).toBe(true);
  });

  it('defines at least two hospital directory listings (informational only)', () => {
    const hospitals = demoListingsByFlow('directory_query');
    expect(hospitals.length).toBeGreaterThanOrEqual(2);
    expect(hospitals.every((item) => item.pricingModel === 'informational-listing')).toBe(true);
  });

  it('uses unique partner phones across the roster', () => {
    const phones = [
      ...DEMO_CUSTOMERS.map((c) => c.phoneE164),
      ...DEMO_PARTNER_LISTINGS.map((p) => p.phoneE164),
      DEMO_UNLISTED_PARTNER.phoneE164,
    ];
    expect(new Set(phones).size).toBe(phones.length);
  });
});
