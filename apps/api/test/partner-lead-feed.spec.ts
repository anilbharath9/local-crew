import { describe, it, expect } from 'vitest';
import { maskPhoneE164, summarizeAnswers } from '../src/lead/partner-lead.presenter';

describe('Partner lead feed presenters (Task 64)', () => {
  it('masks customer phone keeping last 4 digits (Req 16.3)', () => {
    expect(maskPhoneE164('+919876543210')).toBe('+91******3210');
    expect(maskPhoneE164(null)).toBeNull();
  });

  it('summarizes questionnaire answers for feed cards', () => {
    const summary = summarizeAnswers({
      issue: 'No power in kitchen',
      urgency: 'today',
      propertyType: 'apartment',
    });
    expect(summary).toContain('No power in kitchen');
    expect(summary).toContain('today');
  });
});
