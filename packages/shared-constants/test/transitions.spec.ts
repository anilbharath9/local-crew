import { describe, it, expect } from 'vitest';
import {
  LeadStateSchema,
  BookingStateSchema,
  VerificationStateSchema,
} from '@localcrew/shared-types';
import {
  LEAD_TRANSITIONS,
  BOOKING_TRANSITIONS,
  VERIFICATION_TRANSITIONS,
  SERVICE_CATEGORY_SLUGS,
} from '../src';

describe('Transition Maps & Constants', () => {
  describe('Completeness (Task 4.1)', () => {
    it('every LeadState member appears as a key in LEAD_TRANSITIONS', () => {
      const allLeadStates = LeadStateSchema.options;
      for (const state of allLeadStates) {
        expect(LEAD_TRANSITIONS).toHaveProperty(state);
        expect(Array.isArray(LEAD_TRANSITIONS[state])).toBe(true);
      }
    });

    it('every BookingState member appears as a key in BOOKING_TRANSITIONS', () => {
      const allBookingStates = BookingStateSchema.options;
      for (const state of allBookingStates) {
        expect(BOOKING_TRANSITIONS).toHaveProperty(state);
        expect(Array.isArray(BOOKING_TRANSITIONS[state])).toBe(true);
      }
    });

    it('every VerificationState member appears as a key in VERIFICATION_TRANSITIONS', () => {
      const allVerificationStates = VerificationStateSchema.options;
      for (const state of allVerificationStates) {
        expect(VERIFICATION_TRANSITIONS).toHaveProperty(state);
        expect(Array.isArray(VERIFICATION_TRANSITIONS[state])).toBe(true);
      }
    });
  });

  describe('Terminal States have empty outgoing sets (Task 4)', () => {
    it('lead terminal states have empty outgoing sets', () => {
      const terminalStates = ['DECLINED', 'EXPIRED', 'CANCELLED', 'CONVERTED_TO_BOOKING'] as const;
      for (const state of terminalStates) {
        expect(LEAD_TRANSITIONS[state]).toEqual([]);
      }
    });

    it('booking terminal states have empty outgoing sets', () => {
      const terminalStates = [
        'CLOSED',
        'DECLINED',
        'EXPIRED',
        'CANCELLED_BY_CUSTOMER',
        'CANCELLED_BY_PARTNER',
        'NO_SHOW',
        'REFUNDED',
        'ADMIN_CLOSED',
      ] as const;
      for (const state of terminalStates) {
        expect(BOOKING_TRANSITIONS[state]).toEqual([]);
      }
    });

    it('verification terminal states have empty outgoing sets', () => {
      expect(VERIFICATION_TRANSITIONS['revoked']).toEqual([]);
    });
  });

  describe('Service Categories', () => {
    it('contains all defined service categories', () => {
      expect(SERVICE_CATEGORY_SLUGS).toEqual([
        'electrical',
        'plumbing',
        'cleaning',
        'car_drivers',
        'ambulance',
        'hospital',
        'paint_artists',
        'photographers',
        'interior_designers',
      ]);
    });
  });
});
