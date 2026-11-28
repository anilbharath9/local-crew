import { CommonActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { AppTextField } from '../../../shared/ui/AppTextField';
import { PrimaryButton } from '../../../shared/ui/PrimaryButton';
import { AuthFrame } from './AuthFrame';
import { setPendingAction, setPendingPhone } from '../application/authSlice';
import { persistSession } from '../application/session';
import { AuthApiError, requestOtp, verifyOtp } from '../infrastructure/auth-api';
import { getDevicePlatform, getOrCreateDeviceFingerprint } from '../infrastructure/device';
import { isValidOtp } from '../infrastructure/phone';
import type { AuthStackParamList } from './auth-navigation.types';

type Props = NativeStackScreenProps<AuthStackParamList, 'VerifyOtp'>;

export function VerifyOtpScreen({ route, navigation }: Props) {
  const { phone } = route.params;
  const dispatch = useAppDispatch();
  const pendingAction = useAppSelector((state) => state.auth.pendingAction);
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
      dispatch(setPendingPhone(null));

      const action = pendingAction;
      dispatch(setPendingAction(null));

      // Auth is nested under Root — reset the parent stack to resume intent (Req 3.2).
      const rootNavigation = navigation.getParent() ?? navigation;
      const resumeRoute =
        action?.type === 'create_lead'
          ? {
              name: 'LeadCreate' as const,
              params: {
                categoryId: action.categoryId,
                categorySlug: action.categorySlug,
                categoryName: action.categoryName,
                listingId: action.listingId,
                partnerDisplayName: action.partnerDisplayName,
              },
            }
          : action
            ? { name: 'IntentResume' as const, params: { action } }
            : null;

      rootNavigation.dispatch(
        CommonActions.reset({
          index: resumeRoute ? 1 : 0,
          routes: resumeRoute
            ? [{ name: 'MainTabs' }, resumeRoute]
            : [{ name: 'MainTabs' }],
        }),
      );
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
    <AuthFrame
      title="Enter the code"
      subtitle={`We sent a 6-digit code to ${phone}`}
      onBack={() => navigation.goBack()}
    >
      <AppTextField
        label="Verification code"
        value={otp}
        onChangeText={setOtp}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        placeholder="••••••"
        editable={!loading}
        accessibilityLabel="OTP code"
        style={styles.code}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton label="Continue" onPress={onVerify} loading={loading} accessibilityLabel="Verify OTP" />

      <Pressable
        style={styles.linkButton}
        onPress={onResend}
        disabled={resending || loading}
        accessibilityRole="button"
        accessibilityLabel="Resend OTP"
      >
        <Text style={styles.linkText}>{resending ? 'Sending a new code…' : 'Resend code'}</Text>
      </Pressable>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  code: {
    letterSpacing: 8,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginBottom: spacing.md,
  },
  linkButton: {
    marginTop: spacing.md,
    alignItems: 'center',
    padding: spacing.sm,
  },
  linkText: {
    ...typography.body,
    color: colors.brand.primary,
    fontWeight: '700',
  },
});
