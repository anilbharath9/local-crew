import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { clearSession } from '../../auth/application/session';
import { fetchOnboarding } from '../../onboarding/infrastructure/onboarding-api';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function AccountScreen() {
  const navigation = useNavigation<RootNav>();
  const user = useAppSelector((state) => state.auth.user);
  const [signingOut, setSigningOut] = useState(false);
  const [kycStatus, setKycStatus] = useState<string>('…');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const state = await fetchOnboarding();
        if (cancelled) return;
        if (!state) {
          setKycStatus('Not started');
          return;
        }
        const step = state.partner.onboardingStep;
        const review = state.partner.status;
        setKycStatus(`${step} · ${review}`);
      } catch {
        if (!cancelled) setKycStatus('Unavailable');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSignOut() {
    setSigningOut(true);
    try {
      await clearSession();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Account</Text>
      <Text style={styles.body}>
        {user?.phoneE164 ? `Signed in as ${user.phoneE164}` : 'Signed in'}
      </Text>
      <Text style={styles.meta}>KYC / onboarding: {kycStatus}</Text>

      <Pressable
        style={styles.supportButton}
        onPress={() => navigation.navigate('SupportChat')}
        accessibilityRole="button"
        accessibilityLabel="Contact support"
      >
        <Text style={styles.supportButtonText}>Contact support</Text>
      </Pressable>

      <Pressable
        style={[styles.button, signingOut && styles.buttonDisabled]}
        onPress={onSignOut}
        disabled={signingOut}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
      >
        {signingOut ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.buttonText}>Sign out</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.sm,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
  },
  supportButton: {
    borderWidth: 1,
    borderColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
    backgroundColor: '#FFFFFF',
  },
  supportButtonText: {
    color: colors.brand.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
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
