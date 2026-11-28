import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearSession } from '../../auth/application/session';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, radius, shadow, spacing, typography } from '../../../shared/theme/tokens';
import { BrandMark } from '../../../shared/ui/BrandMark';
import { PrimaryButton } from '../../../shared/ui/PrimaryButton';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function AccountScreen() {
  const navigation = useNavigation<RootNav>();
  const insets = useSafeAreaInsets();
  const status = useAppSelector((state) => state.auth.status);
  const user = useAppSelector((state) => state.auth.user);
  const [busy, setBusy] = useState(false);

  const authenticated = status === 'authenticated';
  const phone = user?.phoneE164 ?? '';
  const initial = phone.replace(/\D/g, '').slice(-2) || 'SN';

  async function onSignOut() {
    setBusy(true);
    try {
      await clearSession();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <BrandMark size={44} showWordmark />
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{authenticated ? initial : 'G'}</Text>
        </View>
        <View style={styles.identity}>
          <Text style={styles.name}>{authenticated ? 'Your account' : 'Guest'}</Text>
          <Text style={styles.phone}>{authenticated ? phone || 'Signed in' : 'Browse now, sign in to book'}</Text>
        </View>
      </View>

      <Text style={styles.section}>Account</Text>
      {authenticated ? (
        <>
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('SupportChat')}
            accessibilityRole="button"
            accessibilityLabel="Contact support"
          >
            <Text style={styles.rowTitle}>Support</Text>
            <Text style={styles.rowHint}>Chat with the Local Crew team</Text>
          </Pressable>
          <PrimaryButton label="Sign out" onPress={onSignOut} loading={busy} variant="secondary" />
        </>
      ) : (
        <>
          <Text style={styles.copy}>
            Save bookings, message partners, and pick up a request on any device after you sign in.
          </Text>
          <PrimaryButton
            label="Sign in"
            onPress={() => navigation.navigate('Auth', { screen: 'RequestOtp' })}
            accessibilityLabel="Sign in"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    paddingHorizontal: spacing.lg,
  },
  card: {
    marginTop: spacing.lg,
    backgroundColor: colors.brand.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    ...shadow.card,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.brand.primaryDeep,
    fontWeight: '800',
    fontSize: 18,
  },
  identity: {
    flex: 1,
  },
  name: {
    color: colors.brand.white,
    fontSize: 20,
    fontWeight: '800',
  },
  phone: {
    color: '#D7E4DC',
    marginTop: 4,
  },
  section: {
    ...typography.caption,
    color: colors.brand.muted,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  row: {
    backgroundColor: colors.brand.white,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.brand.line,
  },
  rowTitle: {
    color: colors.brand.ink,
    fontWeight: '800',
    fontSize: 16,
  },
  rowHint: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: 4,
  },
  copy: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
});