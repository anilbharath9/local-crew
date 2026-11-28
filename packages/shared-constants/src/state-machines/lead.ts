import { TransitionMap, LeadState } from '@localcrew/shared-types';

export const LEAD_TRANSITIONS: TransitionMap<LeadState> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  /** CONVERTED_TO_BOOKING allowed for pending-confirmation contact cases (Req 36.16). */
  SUBMITTED: ['ROUTED', 'EXPIRED', 'CANCELLED', 'CONVERTED_TO_BOOKING'],
  ROUTED: ['VIEWED', 'EXPIRED', 'CANCELLED'],
  VIEWED: ['ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'],
  ACCEPTED: ['QUOTED', 'DECLINED', 'CANCELLED', 'CONVERTED_TO_BOOKING'],
  QUOTED: ['CUSTOMER_CONFIRMED', 'DECLINED', 'EXPIRED', 'CANCELLED'],
  CUSTOMER_CONFIRMED: ['CONVERTED_TO_BOOKING', 'CANCELLED'],
  // Terminal states have no outgoing transitions
  DECLINED: [],
  EXPIRED: [],
  CANCELLED: [],
  CONVERTED_TO_BOOKING: [],
};
