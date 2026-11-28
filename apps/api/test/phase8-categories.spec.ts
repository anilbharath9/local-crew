import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_ARTISTS_EXTRA_PROFILE,
  artistEquipmentResourceId,
  isArtistsExtraProfile,
  resolveArtistEquipmentIds,
} from '../src/catalog/artists-profile';
import {
  AMBULANCE_EMERGENCY_NUMBERS,
  DEMO_AMBULANCE_EXTRA_PROFILE,
  isAmbulanceExtraProfile,
} from '../src/catalog/ambulance-profile';
import {
  DEMO_CAR_DRIVER_EXTRA_PROFILE,
  driverMatchesRequestedVehicleClass,
  isCarDriverExtraProfile,
} from '../src/catalog/car-driver-profile';
import {
  CLEANING_SUBCATEGORY_SLUGS,
  DEMO_CLEANING_EXTRA_PROFILE,
  isCleaningExtraProfile,
} from '../src/catalog/cleaning-profile';
import {
  HOSPITAL_BLOCKED_LIVE_CLAIM_KEYS,
  hospitalPayloadHasLiveClaims,
  stripHospitalLiveClaims,
  toHospitalSearchExtraProfile,
  DEMO_HOSPITAL_LOTUS_PROFILE,
} from '../src/catalog/hospital-profile';
import { isAmbulanceFullBookingLifecycleEnabled } from '../src/booking/booking.service';
import {
  CONTACT_FIRST_CATEGORY_SLUGS,
  isContactFirstCategory,
  isHospitalInformationalCategory,
} from '../src/catalog/contact-first';
import { validateAnswersAgainstSchema } from '../src/lead/question-validator';
import { SEED_CATEGORIES } from '../src/seeds/catalog.seed';
import { DEMO_PARTNER_LISTINGS } from '../src/seeds/demo-roster';

function category(slug: string) {
  const found = SEED_CATEGORIES.find((item) => item.slug === slug);
  expect(found).toBeTruthy();
  return found!;
}

describe('Phase 8 categories (Tasks 83–88)', () => {
  describe('Task 83 Cleaning', () => {
    it('defines three subcategory schemas', () => {
      const cleaning = category('cleaning');
      expect(cleaning.questionSchema.beforeAfterMediaRequiresPermission).toBe(true);
      for (const slug of CLEANING_SUBCATEGORY_SLUGS) {
        expect(cleaning.questionSchema.subcategories?.[slug]?.fields.length).toBeGreaterThan(0);
      }
    });

    it('validates house cleaning answers and seeds profile', () => {
      const cleaning = category('cleaning');
      const valid = validateAnswersAgainstSchema(
        {
          subcategory: 'house_cleaning',
          property_type: 'apartment',
          rooms: 2,
          area_size: '2bhk',
          dirt_level: 'moderate',
          supplies: 'partner_brings',
          duration: 'half_day',
          visit_frequency: 'one_time',
          preferred_date: 'ASAP',
        },
        cleaning.questionSchema,
      );
      expect(valid.subcategory).toBe('house_cleaning');
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'cleaning');
      expect(isCleaningExtraProfile(listing?.extraProfile)).toBe(true);
      expect(listing?.extraProfile).toEqual(DEMO_CLEANING_EXTRA_PROFILE);
    });
  });

  describe('Task 84 Car drivers', () => {
    it('collects trip filters and seeds driver_only profile with permitted vehicles', () => {
      const drivers = category('car_drivers');
      const names = drivers.questionSchema.fields.map((f) => f.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'trip_type',
          'pickup_location',
          'vehicle_ownership',
          'vehicle_class',
          'transmission_preference',
        ]),
      );
      const vehicleClass = drivers.questionSchema.fields.find((f) => f.name === 'vehicle_class');
      expect(vehicleClass?.options).toEqual(
        expect.arrayContaining(['hatchback', 'sedan', 'suv', 'mpv']),
      );
      expect(vehicleClass?.options).not.toEqual(expect.arrayContaining(['manual', 'automatic']));
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'car_drivers');
      expect(isCarDriverExtraProfile(listing?.extraProfile)).toBe(true);
      expect(DEMO_CAR_DRIVER_EXTRA_PROFILE.offerType).toBe('driver_only');
      expect(DEMO_CAR_DRIVER_EXTRA_PROFILE.permittedVehicleTypes).toContain('sedan');
      expect(category('car_drivers').slaConfig?.contactFirst).toBe(true);
    });

    it('enforces license vehicle-class compatibility (empty permitted fails closed)', () => {
      expect(driverMatchesRequestedVehicleClass(['sedan', 'suv'], 'sedan')).toBe(true);
      expect(driverMatchesRequestedVehicleClass(['sedan', 'suv'], 'mpv')).toBe(false);
      expect(driverMatchesRequestedVehicleClass([], 'sedan')).toBe(false);
      expect(driverMatchesRequestedVehicleClass(undefined, 'sedan')).toBe(false);
      expect(driverMatchesRequestedVehicleClass(['sedan'], undefined)).toBe(true);
      expect(driverMatchesRequestedVehicleClass(['Sedan'], ' sedan ')).toBe(true);
    });
  });

  describe('Task 85 Ambulance + platform contact-first', () => {
    it('defines contact-first questionnaire and blocks unconfirmed claims', () => {
      const ambulance = category('ambulance');
      const names = ambulance.questionSchema.fields.map((f) => f.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'transport_urgency',
          'transport_type',
          'pickup_location',
          'destination',
          'mobility_needs',
        ]),
      );
      expect(isAmbulanceExtraProfile(DEMO_AMBULANCE_EXTRA_PROFILE)).toBe(true);
      expect(DEMO_AMBULANCE_EXTRA_PROFILE.availableNowClaims).toBeNull();
      expect(AMBULANCE_EMERGENCY_NUMBERS).toEqual({ national: '112', regional: '108' });
      expect(isAmbulanceFullBookingLifecycleEnabled()).toBe(false);
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'ambulance');
      expect(listing?.offeredContactMethods[0]).toBe('call');
      expect(listing?.pricingModel).toBe('contact-only');
    });

    it('applies contact-first to all non-hospital categories with business phones', () => {
      for (const slug of CONTACT_FIRST_CATEGORY_SLUGS) {
        expect(isContactFirstCategory(slug)).toBe(true);
        expect(category(slug).slaConfig?.contactFirst).toBe(true);
        const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === slug);
        expect(listing).toBeTruthy();
        expect(listing!.offeredContactMethods[0]).toBe('call');
        const profile = listing!.extraProfile as Record<string, unknown>;
        const phone =
          (typeof profile.dispatchPhoneE164 === 'string' && profile.dispatchPhoneE164) ||
          (typeof profile.businessPhoneE164 === 'string' && profile.businessPhoneE164);
        expect(phone).toMatch(/^\+91\d{10}$/);
      }
      expect(isHospitalInformationalCategory('hospital')).toBe(true);
      expect(isContactFirstCategory('hospital')).toBe(false);
    });
  });

  describe('Task 86 Hospital', () => {
    it('strips live bed claims and keeps static totalBeds as informational listing', () => {
      const hospital = category('hospital');
      expect(hospital.slaConfig?.blockLiveBedClaims).toBe(true);
      expect(hospital.slaConfig?.contactFirst).toBe(false);
      expect(hospital.slaConfig?.informationalListingOnly).toBe(true);
      const dirty = {
        totalBeds: 120,
        available_beds_live: 4,
        icu_available: true,
        best_hospital_claim: true,
        emergency_admission_assurance: 'guaranteed',
        availableBedsLive: 3,
        icuAvailable: true,
      };
      expect(hospitalPayloadHasLiveClaims(dirty)).toBe(true);
      const clean = stripHospitalLiveClaims(dirty);
      for (const key of HOSPITAL_BLOCKED_LIVE_CLAIM_KEYS) {
        expect(clean[key]).toBeUndefined();
      }
      expect(clean.totalBeds).toBe(120);
      expect(hospitalPayloadHasLiveClaims(clean)).toBe(false);

      const searchShape = toHospitalSearchExtraProfile(dirty);
      expect(hospitalPayloadHasLiveClaims(searchShape)).toBe(false);
      expect(searchShape.totalBeds).toBe(120);
      expect(searchShape.informationalListingOnly).toBe(true);
      expect(searchShape).not.toHaveProperty('available_beds_live');
      expect(searchShape).not.toHaveProperty('icu_available');
      expect(searchShape).not.toHaveProperty('best_hospital_claim');
      expect(searchShape).not.toHaveProperty('emergency_admission_assurance');

      expect(DEMO_HOSPITAL_LOTUS_PROFILE.totalBeds).toBeGreaterThan(0);
      expect(DEMO_HOSPITAL_LOTUS_PROFILE.facilityServices.length).toBeGreaterThan(0);
      expect(DEMO_HOSPITAL_LOTUS_PROFILE.specialties.length).toBeGreaterThan(0);
      const hospitals = DEMO_PARTNER_LISTINGS.filter((l) => l.categorySlug === 'hospital');
      expect(hospitals.length).toBeGreaterThanOrEqual(2);
      for (const h of hospitals) {
        expect(h.pricingModel).toBe('informational-listing');
        expect(h.flowKind).toBe('directory_query');
      }
    });
  });

  describe('Task 87 Paint Artists + Photographers + Interior Designers', () => {
    it('defines paint questionnaire and paint artist profile', () => {
      const paint = category('paint_artists');
      const names = paint.questionSchema.fields.map((f) => f.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'work_type',
          'property_type',
          'approx_area_sqft',
          'preferred_start',
          'budget_band',
        ]),
      );
      expect(isArtistsExtraProfile(DEMO_ARTISTS_EXTRA_PROFILE)).toBe(true);
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'paint_artists');
      expect(listing?.extraProfile).toEqual(DEMO_ARTISTS_EXTRA_PROFILE);
      expect(category('paint_artists').slaConfig?.contactFirst).toBe(true);
    });

    it('defines photographers contact-first like car drivers / ambulance', () => {
      const photographers = category('photographers');
      expect(photographers.slaConfig?.contactFirst).toBe(true);
      expect(photographers.questionSchema.fields.map((f) => f.name)).toEqual(
        expect.arrayContaining(['shoot_type', 'event_datetime', 'venue_or_location', 'video_needed']),
      );
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'photographers');
      expect(listing?.offeredContactMethods[0]).toBe('call');
      expect(listing?.flowKind).toBe('contact_then_booking');
      expect(listing?.pricingModel).toBe('contact-only');
      expect(isContactFirstCategory('photographers')).toBe(true);
    });

    it('defines interior designers contact-first like other non-hospital services', () => {
      const interiors = category('interior_designers');
      expect(interiors.slaConfig?.contactFirst).toBe(true);
      expect(interiors.questionSchema.fields.map((f) => f.name)).toEqual(
        expect.arrayContaining([
          'project_type',
          'property_type',
          'approx_area_sqft',
          'preferred_start',
          'budget_band',
        ]),
      );
      const listing = DEMO_PARTNER_LISTINGS.find((l) => l.categorySlug === 'interior_designers');
      expect(listing?.offeredContactMethods[0]).toBe('call');
      expect(listing?.flowKind).toBe('contact_then_booking');
      expect(listing?.pricingModel).toBe('contact-only');
      expect(isContactFirstCategory('interior_designers')).toBe(true);
    });

    it('derives deterministic equipment resource IDs for paint booking reservation', () => {
      const listingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const a = artistEquipmentResourceId(listingId, 'spray_gun');
      const b = artistEquipmentResourceId(listingId, 'spray_gun');
      const c = artistEquipmentResourceId(listingId, 'ladder_set');
      expect(a).toBe(b);
      expect(a).not.toBe(c);
      expect(a).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      const resolved = resolveArtistEquipmentIds({
        listingId,
        equipmentKeys: DEMO_ARTISTS_EXTRA_PROFILE.instrumentsOrEquipment,
      });
      expect(resolved).toHaveLength(DEMO_ARTISTS_EXTRA_PROFILE.instrumentsOrEquipment.length);
      expect(
        resolveArtistEquipmentIds({
          explicitIds: ['11111111-1111-4111-8111-111111111111'],
          listingId,
          equipmentKeys: ['ignored'],
        }),
      ).toEqual(['11111111-1111-4111-8111-111111111111']);
    });
  });

  describe('Task 88 Checkpoint', () => {
    it('validates sample answers for all seven categories and rejects invalid ones', () => {
      const samples: Record<string, Record<string, unknown>> = {
        electrical: {
          work_type: 'switch_socket_fault',
          symptoms: 'tripping_mcb',
          urgency: 'today',
          property_type: 'independent_house',
          service_location: 'Sircilla',
          desired_time: 'morning',
        },
        plumbing: {
          problem_type: 'leak',
          severity: 'moderate',
          urgency: 'today',
          service_location: 'Sircilla',
          preferred_action: 'quote',
        },
        cleaning: {
          subcategory: 'ac_service',
          ac_type: 'split',
          ac_count: 1,
          access_height: 'easy_indoor',
          symptoms: 'routine_service',
          additional_charges_ok: true,
        },
        car_drivers: {
          trip_type: 'one_way',
          pickup_location: 'Sircilla bus stand',
          trip_datetime: '2026-12-01 10:00',
          vehicle_ownership: 'own_vehicle',
          vehicle_class: 'sedan',
        },
        ambulance: {
          transport_urgency: 'non_emergency',
          transport_type: 'patient_transfer',
          pickup_location: 'Home',
          destination: 'Lotus Hospital',
          mobility_needs: 'stretcher',
          preferred_time: 'ASAP',
          attendant_needed: true,
        },
        hospital: {
          inquiry_type: 'department_info',
          department: 'orthopedics',
        },
        paint_artists: {
          work_type: 'interior_walls',
          property_type: 'apartment',
          approx_area_sqft: 900,
          preferred_start: 'next week',
          surface_condition: 'good',
          budget_band: '15k_40k',
        },
        photographers: {
          shoot_type: 'wedding',
          event_datetime: '2026-12-20 16:00',
          venue_or_location: 'Sircilla community hall',
          coverage_hours: 6,
          video_needed: true,
          budget_band: '15k_40k',
        },
        interior_designers: {
          project_type: 'single_room',
          property_type: 'apartment',
          approx_area_sqft: 400,
          preferred_start: 'this month',
          style_preference: 'modern',
          budget_band: '25k_1L',
        },
      };

      for (const slug of Object.keys(samples)) {
        const schema = category(slug).questionSchema;
        expect(() => validateAnswersAgainstSchema(samples[slug]!, schema)).not.toThrow();
        expect(() => validateAnswersAgainstSchema({ bad: true }, schema)).toThrow();
      }
    });

    it('keeps platform contact-first (non-hospital) and hospital informational policy', () => {
      for (const slug of CONTACT_FIRST_CATEGORY_SLUGS) {
        expect(category(slug).slaConfig?.contactFirst).toBe(true);
      }
      expect(category('hospital').slaConfig?.contactFirst).toBe(false);
      expect(category('hospital').slaConfig?.informationalListingOnly).toBe(true);
      expect(category('hospital').slaConfig?.blockLiveBedClaims).toBe(true);
      expect(AMBULANCE_EMERGENCY_NUMBERS.national).toBe('112');
    });
  });
});

describe('Task 87 atomic equipment reservation', () => {
  it('reserves equipment set atomically and conflicts on overlap', async () => {
    const { AvailabilityService } = await import('../src/availability/availability.service');
    const { ReservationConflictError } = await import(
      '../src/availability/errors/reservation-conflict.error'
    );

    const saved: Array<Record<string, unknown>> = [];
    const manager = {
      getRepository: () => ({
        create: (data: Record<string, unknown>) => data,
        save: async (data: Record<string, unknown>) => {
          const row = { id: `res-${saved.length + 1}`, ...data };
          saved.push(row);
          return row;
        },
      }),
      query: vi.fn(async (sql: string) => {
        if (sql.includes('FOR UPDATE') && saved.some((r) => r.resourceType === 'equipment')) {
          // Second call conflicts with first equipment reservation
          if (saved.length >= 2) {
            return [
              {
                id: 'existing',
                resource_id: 'eq-1',
                category_id: 'cat-artists',
                start_time: new Date('2026-12-01T10:00:00Z'),
                end_time: new Date('2026-12-01T12:00:00Z'),
                status: 'held',
              },
            ];
          }
        }
        return [];
      }),
    };

    const dataSource = {
      transaction: async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager),
    };

    const service = new AvailabilityService(dataSource as any, { emit: vi.fn() } as any, {} as any);

    const first = await service.reserveResources({
      equipmentIds: ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'],
      categoryId: '33333333-3333-4333-8333-333333333333',
      startTime: '2026-12-01T10:00:00Z',
      endTime: '2026-12-01T12:00:00Z',
      status: 'held',
    });
    expect(first).toHaveLength(2);
    expect(first.every((r) => r.resourceType === 'equipment')).toBe(true);

    await expect(
      service.reserveResources({
        equipmentIds: ['11111111-1111-4111-8111-111111111111'],
        categoryId: '33333333-3333-4333-8333-333333333333',
        startTime: '2026-12-01T11:00:00Z',
        endTime: '2026-12-01T13:00:00Z',
        status: 'held',
      }),
    ).rejects.toBeInstanceOf(ReservationConflictError);
  });
});
