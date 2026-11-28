import { apiFetch } from '../../../shared/api/client';
import type { CatalogCategory, OnboardingState, OnboardingStep } from '../domain/types';

export class OnboardingApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'OnboardingApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | { message?: string } };
    if (typeof body.message === 'string') return body.message;
    if (body.message && typeof body.message === 'object' && body.message.message) {
      return body.message.message;
    }
  } catch {
    // ignore
  }
  return `Onboarding request failed (${response.status})`;
}

export async function fetchOnboarding(): Promise<OnboardingState | null> {
  const response = await apiFetch('/partner/onboarding');
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new OnboardingApiError(response.status, await readError(response));
  }
  return (await response.json()) as OnboardingState;
}

export type UpsertOnboardingBody = {
  step: OnboardingStep;
  displayName?: string;
  partnerType?: 'individual' | 'organization';
  categoryIds?: string[];
  address?: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  coverage?: {
    type: 'radius' | 'pincode';
    radiusKm?: number;
    pincodes?: string[];
  };
  evidence?: Array<{ type: string; uploadRef: string }>;
  consentAccepted?: boolean;
};

export async function upsertOnboarding(body: UpsertOnboardingBody): Promise<OnboardingState> {
  const response = await apiFetch('/partner/onboarding', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new OnboardingApiError(response.status, await readError(response));
  }
  return (await response.json()) as OnboardingState;
}

export async function fetchCatalogCategories(): Promise<CatalogCategory[]> {
  const response = await apiFetch('/catalog/categories', { skipAuth: true });
  if (!response.ok) {
    throw new OnboardingApiError(response.status, await readError(response));
  }
  const body = (await response.json()) as { categories: CatalogCategory[] };
  return body.categories ?? [];
}
