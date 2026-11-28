import { describe, expect, it } from 'vitest';
import {
  DEMO_ELECTRICAL_EXTRA_PROFILE,
  isElectricalExtraProfile,
} from '../src/catalog/electrical-profile';
import { validateAnswersAgainstSchema } from '../src/lead/question-validator';
import { SEED_CATEGORIES } from '../src/seeds/catalog.seed';
import { DEMO_PARTNER_LISTINGS, SIRCILLA_DEMO_POINT } from '../src/seeds/demo-roster';

describe('Task 81: Electrical Works category', () => {
  const electrical = SEED_CATEGORIES.find((item) => item.slug === 'electrical');

  it('defines full v1 questionnaire fields for Req 32.1', () => {
    expect(electrical).toBeTruthy();
    const names = (electrical!.questionSchema.fields ?? []).map((field) => field.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'work_type',
        'symptoms',
        'urgency',
        'property_type',
        'service_location',
        'desired_time',
      ]),
    );
    expect(electrical!.questionSchema.allowPhotos).toBe(true);
    expect(electrical!.questionSchema.estimatedMinutes).toBeGreaterThanOrEqual(3);
  });

  it('configures high-risk safety messages for panel/main-line and burning symptoms', () => {
    const messages = electrical!.questionSchema.safetyMessages ?? [];
    expect(messages.length).toBeGreaterThanOrEqual(2);
    expect(messages.some((item) => item.whenIn.includes('panel_upgrade'))).toBe(true);
    expect(messages.some((item) => item.whenIn.includes('burning_smell'))).toBe(true);
    expect(messages.every((item) => item.message.length > 20)).toBe(true);
  });

  it('accepts valid electrical answers and rejects missing required fields', () => {
    const schema = electrical!.questionSchema;
    const valid = validateAnswersAgainstSchema(
      {
        work_type: 'switch_socket_fault',
        symptoms: 'tripping_mcb',
        urgency: 'today',
        property_type: 'independent_house',
        service_location: 'Near bus stand, Sircilla',
        desired_time: 'morning',
        notes: 'Demo note',
      },
      schema,
    );
    expect(valid.work_type).toBe('switch_socket_fault');

    expect(() =>
      validateAnswersAgainstSchema(
        {
          work_type: 'switch_socket_fault',
          symptoms: 'tripping_mcb',
        },
        schema,
      ),
    ).toThrow();
  });

  it('seeds DEMO electrical partner in Sircilla with extra_profile shape', () => {
    const listing = DEMO_PARTNER_LISTINGS.find((item) => item.categorySlug === 'electrical');
    expect(listing).toBeTruthy();
    expect(listing!.title).toContain('Sircilla');
    expect(listing!.extraProfile).toEqual(DEMO_ELECTRICAL_EXTRA_PROFILE);
    expect(isElectricalExtraProfile(listing!.extraProfile)).toBe(true);
    expect(DEMO_ELECTRICAL_EXTRA_PROFILE.operatingArea.toLowerCase()).toContain('sircilla');
    expect(SIRCILLA_DEMO_POINT).toEqual({ lat: 18.38, lng: 78.83 });
  });
});
