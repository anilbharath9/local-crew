import { TransitionMap, VerificationState } from '@localcrew/shared-types';

export const VERIFICATION_TRANSITIONS: TransitionMap<VerificationState> = {
  not_started: ['draft'],
  draft: ['submitted'],
  submitted: ['automated_precheck', 'pending_human_review'],
  automated_precheck: ['pending_human_review', 'needs_correction', 'rejected'],
  pending_human_review: ['approved', 'needs_correction', 'rejected'],
  needs_correction: ['submitted', 'rejected'],
  // Terminal / suspended
  approved: ['suspended', 'expired', 'revoked'],
  rejected: ['draft'], // appeal path
  suspended: ['approved', 'revoked'],
  expired: ['draft'], // re-verification
  revoked: [],
};
