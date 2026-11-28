import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { AppTextField } from '../../../shared/ui/AppTextField';
import { PrimaryButton } from '../../../shared/ui/PrimaryButton';
import { setPendingPhone } from '../application/authSlice';
import { AuthApiError, requestOtp } from '../infrastructure/auth-api';
import { normalizePhoneE164 } from '../infrastructure/phone';
import { AuthFrame } from './AuthFrame';
import type { AuthStackParamList } from './auth-navigation.types';

type Props = NativeStackScreenProps<AuthStackParamList, 'RequestOtp'>;

export function RequestOtpScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const pendingAction = useAppSelector((state) => state.auth.pendingAction);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const intentHint =
    pendingAction?.type === 'create_lead'
      ? 'Sign in to send your request to nearby professionals.'
      : pendingAction?.type === 'request_callback'
        ? 'Sign in so a partner can call you back.'
        : pendingAction?.type === 'make_booking'
          ? 'Sign in to confirm this booking.'
          : 'Use your mobile number. We will text a 6-digit code.';

  async function onSubmit() {
    setError(null);
    const e164 = normalizePhoneE164(phone);
    if (!e164) {
      setError('Enter a valid Indian mobile number (10 digits or +91…).');
      return;
    }

    setLoading(true);
    try {
      await requestOtp(e164);
      dispatch(setPendingPhone(e164));
      navigation.navigate('VerifyOtp', { phone: e164 });
    } catch (err) {
      const message =
        err instanceof AuthApiError ? err.message : 'Unable to send OTP. Try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title="Welcome" subtitle={intentHint}>
      <AppTextField
        label="Mobile number"
        prefix="+91"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        placeholder="98765 43210"
        editable={!loading}
        accessibilityLabel="Phone number"
        maxLength={16}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton label="Send code" onPress={onSubmit} loading={loading} accessibilityLabel="Send OTP" />

      <View style={styles.note}>
        <Text style={styles.noteTitle}>Your number stays private</Text>
        <Text style={styles.noteBody}>
          Partners see it only after you request a callback, lead, or booking.
        </Text>
      </View>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginBottom: spacing.md,
  },
  note: {
    marginTop: spacing.lg,
    backgroundColor: colors.brand.white,
    borderRadius: 16,
    padding: spacing.md,
  },
  noteTitle: {
    color: colors.brand.ink,
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  noteBody: {
    ...typography.caption,
    color: colors.brand.muted,
    lineHeight: 18,
  },
});
