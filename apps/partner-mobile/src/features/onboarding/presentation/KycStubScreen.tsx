import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import {
  isOnboardingComplete,
  nextOnboardingStep,
  ONBOARDING_STEPS,
  type CatalogCategory,
  type OnboardingStep,
  type PartnerOnboarding,
} from '../domain/types';
import {
  fetchCatalogCategories,
  OnboardingApiError,
  upsertOnboarding,
  type UpsertOnboardingBody,
} from '../infrastructure/onboarding-api';

type Props = {
  partner: PartnerOnboarding | null;
  onComplete: () => Promise<void>;
};

const STEP_LABELS: Record<OnboardingStep, string> = {
  phone_verification: 'Phone verified',
  individual_or_org: 'Profile type',
  category_selection: 'Service category',
  address_and_coverage: 'Address & coverage',
  evidence_upload: 'KYC evidence (stub)',
  consent: 'Consent & submit',
};

function resolveTargetStep(partner: PartnerOnboarding | null): OnboardingStep {
  if (!partner) return 'phone_verification';
  if (isOnboardingComplete(partner)) return 'consent';
  return nextOnboardingStep(partner.onboardingStep as OnboardingStep);
}

export function KycStubScreen({ partner, onComplete }: Props) {
  const user = useAppSelector((state) => state.auth.user);
  const [displayName, setDisplayName] = useState(
    partner?.displayName && partner.displayName !== 'Partner'
      ? partner.displayName
      : '',
  );
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localPartner, setLocalPartner] = useState<PartnerOnboarding | null>(partner);

  const targetStep = useMemo(() => resolveTargetStep(localPartner), [localPartner]);
  const stepIndex = ONBOARDING_STEPS.indexOf(targetStep);

  useEffect(() => {
    setLocalPartner(partner);
  }, [partner]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingCategories(true);
      try {
        const list = await fetchCatalogCategories();
        if (cancelled) return;
        setCategories(list);
        setSelectedCategoryId((prev) => prev ?? list[0]?.id ?? null);
      } catch {
        if (!cancelled) {
          setCategories([]);
        }
      } finally {
        if (!cancelled) setLoadingCategories(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const buildBody = useCallback((): UpsertOnboardingBody => {
    const name =
      displayName.trim() ||
      localPartner?.displayName ||
      (user?.phoneE164 ? `Partner ${user.phoneE164.slice(-4)}` : 'Partner');

    switch (targetStep) {
      case 'phone_verification':
        return { step: 'phone_verification', displayName: name };
      case 'individual_or_org':
        return {
          step: 'individual_or_org',
          partnerType: 'individual',
          displayName: name,
        };
      case 'category_selection':
        if (!selectedCategoryId) {
          throw new Error('Select a service category to continue.');
        }
        return { step: 'category_selection', categoryIds: [selectedCategoryId] };
      case 'address_and_coverage':
        return {
          step: 'address_and_coverage',
          address: {
            line1: 'Stub address — demo only',
            city: 'Sircilla',
            state: 'Telangana',
            pincode: '505301',
          },
          coverage: { type: 'radius', radiusKm: 10 },
        };
      case 'evidence_upload':
        return {
          step: 'evidence_upload',
          evidence: [
            {
              type: 'aadhaar_digilocker_stub',
              uploadRef: `stub/kyc/${user?.id ?? 'partner'}/aadhaar.jpg`,
            },
          ],
        };
      case 'consent':
        return { step: 'consent', consentAccepted: true };
    }
  }, [displayName, localPartner?.displayName, selectedCategoryId, targetStep, user?.id, user?.phoneE164]);

  async function onContinue() {
    setError(null);
    setSubmitting(true);
    try {
      const body = buildBody();
      const result = await upsertOnboarding(body);
      setLocalPartner(result.partner);
      if (isOnboardingComplete(result.partner)) {
        await onComplete();
      }
    } catch (err) {
      const message =
        err instanceof OnboardingApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to continue onboarding.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>KYC stub</Text>
      <Text style={styles.title}>Complete partner setup</Text>
      <Text style={styles.body}>
        Phone OTP is done. Finish this short stub so duty, leads, and jobs can run. Real DigiLocker /
        face checks stay deferred.
      </Text>

      <View style={styles.progress}>
        {ONBOARDING_STEPS.map((step, index) => {
          const done =
            localPartner != null &&
            (isOnboardingComplete(localPartner) ||
              ONBOARDING_STEPS.indexOf(localPartner.onboardingStep as OnboardingStep) >= index);
          const active = step === targetStep;
          return (
            <View
              key={step}
              style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}
            />
          );
        })}
      </View>
      <Text style={styles.stepLabel}>
        Step {Math.max(stepIndex, 0) + 1} of {ONBOARDING_STEPS.length}: {STEP_LABELS[targetStep]}
      </Text>

      {(targetStep === 'phone_verification' || targetStep === 'individual_or_org') && (
        <View style={styles.fieldBlock}>
          <Text style={styles.label}>Display name</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your business or name"
            placeholderTextColor={colors.brand.muted}
            editable={!submitting}
            accessibilityLabel="Display name"
          />
          {targetStep === 'individual_or_org' ? (
            <Text style={styles.hint}>Stub uses individual partner type.</Text>
          ) : null}
        </View>
      )}

      {targetStep === 'category_selection' && (
        <View style={styles.fieldBlock}>
          <Text style={styles.label}>Service category</Text>
          {loadingCategories ? (
            <ActivityIndicator color={colors.brand.primary} />
          ) : categories.length === 0 ? (
            <Text style={styles.error}>No categories found. Seed the catalog first.</Text>
          ) : (
            categories.map((category) => {
              const selected = category.id === selectedCategoryId;
              return (
                <Pressable
                  key={category.id}
                  style={[styles.choice, selected && styles.choiceSelected]}
                  onPress={() => setSelectedCategoryId(category.id)}
                  disabled={submitting}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                    {category.displayName}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      )}

      {targetStep === 'address_and_coverage' && (
        <Text style={styles.hint}>
          Uses stub Sircilla address and 10 km radius coverage. Change later in Availability.
        </Text>
      )}

      {targetStep === 'evidence_upload' && (
        <Text style={styles.hint}>
          Uploads a stub Aadhaar DigiLocker reference — no real document upload in this phase.
        </Text>
      )}

      {targetStep === 'consent' && (
        <Text style={styles.hint}>
          Submits for review (`pending`). Ops can continue while admin verification is pending.
        </Text>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.button, submitting && styles.buttonDisabled]}
        onPress={onContinue}
        disabled={submitting || (targetStep === 'category_selection' && !selectedCategoryId)}
        accessibilityRole="button"
        accessibilityLabel="Continue onboarding"
      >
        {submitting ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.buttonText}>
            {targetStep === 'consent' ? 'Submit & continue' : 'Continue'}
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  eyebrow: {
    ...typography.caption,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
  },
  progress: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#C9D1CC',
  },
  dotDone: {
    backgroundColor: colors.brand.primary,
  },
  dotActive: {
    backgroundColor: colors.brand.accent,
  },
  stepLabel: {
    ...typography.caption,
    color: colors.brand.ink,
    marginBottom: spacing.lg,
    fontWeight: '600',
  },
  fieldBlock: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.caption,
    color: colors.brand.ink,
    marginBottom: spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    fontSize: 16,
    color: colors.brand.ink,
    backgroundColor: '#fff',
  },
  hint: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  choice: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: '#fff',
  },
  choiceSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  choiceText: {
    ...typography.body,
    color: colors.brand.ink,
  },
  choiceTextSelected: {
    fontWeight: '600',
    color: colors.brand.primary,
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginBottom: spacing.md,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: colors.brand.surface,
    fontSize: 16,
    fontWeight: '600',
  },
});
