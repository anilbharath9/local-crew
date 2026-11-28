import { useCallback, useEffect, useState } from 'react';

import {
  fetchOnboarding,
  OnboardingApiError,
} from '../infrastructure/onboarding-api';
import { isOnboardingComplete, type PartnerOnboarding } from '../domain/types';

export type OnboardingGateStatus = 'idle' | 'loading' | 'ready' | 'error';

export type OnboardingGate = {
  status: OnboardingGateStatus;
  needsKyc: boolean;
  partner: PartnerOnboarding | null;
  error: string | null;
  refresh: () => Promise<void>;
};

/**
 * Gates MainTabs until the partner completes the KYC/onboarding stub (consent step).
 * Duty and job APIs require a partner row — onboarding creates it.
 */
export function useOnboardingGate(enabled: boolean): OnboardingGate {
  const [status, setStatus] = useState<OnboardingGateStatus>(enabled ? 'loading' : 'idle');
  const [partner, setPartner] = useState<PartnerOnboarding | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setStatus('idle');
      setPartner(null);
      setError(null);
      return;
    }

    setStatus('loading');
    setError(null);
    try {
      const state = await fetchOnboarding();
      setPartner(state?.partner ?? null);
      setStatus('ready');
    } catch (err) {
      const message =
        err instanceof OnboardingApiError ? err.message : 'Unable to load onboarding status.';
      setError(message);
      setStatus('error');
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    status,
    needsKyc: enabled && status === 'ready' ? !isOnboardingComplete(partner) : false,
    partner,
    error,
    refresh,
  };
}
