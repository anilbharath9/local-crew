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

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { persistSession } from '../application/session';
import { AuthApiError, requestOtp, verifyOtp } from '../infrastructure/auth-api';
import { getDevicePlatform, getOrCreateDeviceFingerprint } from '../infrastructure/device';
import { isValidOtp } from '../infrastructure/phone';
import type { AuthStackParamList } from './auth-navigation.types';

type Props = NativeStackScreenProps<AuthStackParamList, 'VerifyOtp'>;

export function VerifyOtpScreen({ route, navigation }: Props) {
  const { phone } = route.params;
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onVerify() {
    setError(null);
    const code = otp.trim();
    if (!isValidOtp(code)) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const result = await verifyOtp({
        phone,
        otp: code,
        deviceFingerprint: getOrCreateDeviceFingerprint(),
        platform: getDevicePlatform(),
      });
      await persistSession(result.user, result.tokens);
    } catch (err) {
      const message =
        err instanceof AuthApiError ? err.message : 'Verification failed. Try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    setResending(true);
    try {
      await requestOtp(phone);
    } catch (err) {
      const message =
        err instanceof AuthApiError ? err.message : 'Unable to resend OTP.';
      setError(message);
    } finally {
      setResending(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Enter OTP</Text>
      <Text style={styles.body}>Code sent to {phone}</Text>

      <Text style={styles.label}>6-digit code</Text>
      <TextInput
        style={styles.input}
        value={otp}
        onChangeText={setOtp}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        placeholder="123456"
        placeholderTextColor={colors.brand.muted}
        editable={!loading}
        accessibilityLabel="OTP code"
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={onVerify}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Verify OTP"
      >
        {loading ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.buttonText}>Verify</Text>
        )}
      </Pressable>

      <Pressable
        style={styles.linkButton}
        onPress={onResend}
        disabled={resending || loading}
        accessibilityRole="button"
        accessibilityLabel="Resend OTP"
      >
        <Text style={styles.linkText}>{resending ? 'Resending…' : 'Resend OTP'}</Text>
      </Pressable>

      <Pressable
        style={styles.linkButton}
        onPress={() => navigation.goBack()}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Change phone number"
      >
        <Text style={styles.linkText}>Change phone number</Text>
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
    fontSize: 20,
    letterSpacing: 8,
    color: colors.brand.ink,
    backgroundColor: '#fff',
    marginBottom: spacing.md,
    textAlign: 'center',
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
  linkButton: {
    marginTop: spacing.md,
    alignItems: 'center',
    padding: spacing.sm,
  },
  linkText: {
    ...typography.body,
    color: colors.brand.primary,
  },
});
