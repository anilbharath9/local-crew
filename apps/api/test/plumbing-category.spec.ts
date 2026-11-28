import { describe, expect, it } from 'vitest';
import {
  DEMO_PLUMBING_EXTRA_PROFILE,
  PLUMBING_CANCELLATION_POLICY,
  PLUMBING_COMPLAINT_SLA,
  isPlumbingExtraProfile,
} from '../src/catalog/plumbing-profile';
import { validateAnswersAgainstSchema } from '../src/lead/question-validator';
import { SEED_CATEGORIES } from '../src/seeds/catalog.seed';
import { DEMO_PARTNER_LISTINGS } from '../src/seeds/demo-roster';

describe('Task 82: Plumbing Works category', () => {
  const plumbing = SEED_CATEGORIES.find((item) => item.slug === 'plumbing');

  it('defines full v1 questionnaire for Req 33.1', () => {
    expect(plumbing).toBeTruthy();
    const names = (plumbing!.questionSchema.fields ?? []).map((field) => field.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'problem_type',
        'severity',
        'urgency',
        'service_location',
        'preferred_action',
      ]),
    );
    expect(plumbing!.questionSchema.allowPhotos).toBe(true);
    expect(plumbing!.questionSchema.allowVideo).toBe(true);
  });

  it('configures refund and dispute SLA on category policy (Req 33.4)', () => {
    expect(plumbing!.slaConfig?.complaintRefundDispute).toEqual(PLUMBING_COMPLAINT_SLA);
    expect(plumbing!.cancellationPolicy).toEqual(PLUMBING_CANCELLATION_POLICY);
    expect(PLUMBING_COMPLAINT_SLA.disputeFirstResponseHours).toBe(24);
    expect(PLUMBING_COMPLAINT_SLA.refundResponseHours).toBe(48);
  });

  it('accepts valid plumbing answers and rejects incomplete ones', () => {
    const schema = plumbing!.questionSchema;
    const valid = validateAnswersAgainstSchema(
      {
        problem_type: 'leak',
        severity: 'moderate',
        urgency: 'today',
        service_location: 'Near old bus stand, Sircilla',
        preferred_action: 'visit',
      },
      schema,
    );
    expect(valid.preferred_action).toBe('visit');

    expect(() =>
      validateAnswersAgainstSchema(
        {
          problem_type: 'leak',
          severity: 'moderate',
        },
        schema,
      ),
    ).toThrow();
  });

  it('seeds DEMO plumbing partner in Sircilla with extra_profile', () => {
    const listing = DEMO_PARTNER_LISTINGS.find((item) => item.categorySlug === 'plumbing');
    expect(listing).toBeTruthy();
    expect(listing!.title).toContain('Sircilla');
    expect(listing!.extraProfile).toEqual(DEMO_PLUMBING_EXTRA_PROFILE);
    expect(isPlumbingExtraProfile(listing!.extraProfile)).toBe(true);
    expect(DEMO_PLUMBING_EXTRA_PROFILE.workZones.some((z) => /sircilla/i.test(z))).toBe(true);
  });
});
