import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useAppDispatch } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { setPendingPhone } from '../application/authSlice';
import { AuthApiError, requestOtp } from '../infrastructure/auth-api';
import { normalizePhoneE164 } from '../infrastructure/phone';
import type { AuthStackParamList } from './auth-navigation.types';

type Props = NativeStackScreenProps<AuthStackParamList, 'RequestOtp'>;

export function RequestOtpScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <View style={styles.container}>
      <Text style={styles.title}>Partner sign in</Text>
      <Text style={styles.body}>We&apos;ll send a 6-digit code to your mobile number.</Text>

      <Text style={styles.label}>Phone number</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        placeholder="9876543210"
        placeholderTextColor={colors.brand.muted}
        editable={!loading}
        accessibilityLabel="Phone number"
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={onSubmit}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Send OTP"
      >
        {loading ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.buttonText}>Send OTP</Text>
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
    marginBottom: spacing.lg,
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
    marginBottom: spacing.md,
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
