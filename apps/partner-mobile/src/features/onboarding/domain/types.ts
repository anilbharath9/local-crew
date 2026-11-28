export const ONBOARDING_STEPS = [
  'phone_verification',
  'individual_or_org',
  'category_selection',
  'address_and_coverage',
  'evidence_upload',
  'consent',
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type PartnerOnboarding = {
  id: string;
  displayName: string;
  partnerType: 'individual' | 'organization';
  status: 'pending' | 'needs_changes' | 'approved' | 'rejected';
  onboardingStep: OnboardingStep | string;
  consentAcceptedAt?: string | null;
};

export type OnboardingState = {
  partner: PartnerOnboarding;
  enrollments: Array<{ id: string; categoryId: string; status: string }>;
};

export type CatalogCategory = {
  id: string;
  slug: string;
  displayName: string;
};

export function isOnboardingComplete(partner: PartnerOnboarding | null | undefined): boolean {
  if (!partner) return false;
  return partner.onboardingStep === 'consent' || Boolean(partner.consentAcceptedAt);
}

export function nextOnboardingStep(current: OnboardingStep | null): OnboardingStep {
  if (!current) return 'phone_verification';
  const idx = ONBOARDING_STEPS.indexOf(current);
  if (idx < 0) return 'phone_verification';
  if (idx >= ONBOARDING_STEPS.length - 1) return 'consent';
  return ONBOARDING_STEPS[idx + 1];
}
