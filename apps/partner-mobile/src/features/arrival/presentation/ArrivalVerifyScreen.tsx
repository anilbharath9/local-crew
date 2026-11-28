import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { ArrivalVerifyMethod } from '../domain/types';
import {
  ArrivalApiError,
  friendlyArrivalError,
  verifyArrival,
} from '../infrastructure/arrival-api';
import { CodeEntryPanel } from './CodeEntryPanel';
import { ManualOverridePanel } from './ManualOverridePanel';
import { QrScanPanel } from './QrScanPanel';

type ArrivalVerifyParams = { ArrivalVerify: { bookingId: string } };
type Props = NativeStackScreenProps<ArrivalVerifyParams, 'ArrivalVerify'>;

const METHODS: { id: ArrivalVerifyMethod; label: string; blurb: string }[] = [
  { id: 'qr', label: 'Scan QR', blurb: 'Scan the customer app QR' },
  { id: 'code', label: '3-digit code', blurb: 'Enter the shared code' },
  { id: 'manual_override', label: 'Manual confirm', blurb: 'Confirm identity on site' },
];

export function ArrivalVerifyScreen({ route, navigation }: Props) {
  const { bookingId } = route.params;
  const [method, setMethod] = useState<ArrivalVerifyMethod>('qr');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const submit = useCallback(
    async (
      body:
        | { method: 'qr'; qrToken: string }
        | { method: 'code'; arrivalCode: string }
        | { method: 'manual_override'; confirmedIdentity: true; overrideReason: string },
    ) => {
      setBusy(true);
      setError(null);
      try {
        const result = await verifyArrival(bookingId, body);
        if (result.status === 'ARRIVED') {
          setSuccess(true);
        } else {
          setError(`Unexpected status: ${result.status}`);
        }
      } catch (err) {
        if (err instanceof ArrivalApiError) {
          setError(friendlyArrivalError(err));
        } else {
          setError(err instanceof Error ? err.message : 'Arrival verification failed');
        }
      } finally {
        setBusy(false);
      }
    },
    [bookingId],
  );

  if (success) {
    return (
      <View style={styles.centered}>
        <Text style={styles.successTitle}>Arrival verified</Text>
        <Text style={styles.successBody}>Booking is now Arrived. You can start the work session.</Text>
        <Pressable style={styles.button} onPress={() => navigation.goBack()}>
          <Text style={styles.buttonText}>Done</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Verify arrival</Text>
      <Text style={styles.caption}>Booking {bookingId}</Text>

      <View style={styles.methodRow}>
        {METHODS.map((item) => {
          const active = method === item.id;
          return (
            <Pressable
              key={item.id}
              style={[styles.methodChip, active && styles.methodChipActive]}
              onPress={() => {
                setMethod(item.id);
                setError(null);
              }}
              disabled={busy}
            >
              <Text style={[styles.methodLabel, active && styles.methodLabelActive]}>
                {item.label}
              </Text>
              <Text style={[styles.methodBlurb, active && styles.methodBlurbActive]}>
                {item.blurb}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {method === 'qr' ? (
        <QrScanPanel
          disabled={busy}
          onTokenScanned={(qrToken) => void submit({ method: 'qr', qrToken })}
        />
      ) : null}

      {method === 'code' ? (
        <CodeEntryPanel
          disabled={busy}
          onSubmitCode={(arrivalCode) => void submit({ method: 'code', arrivalCode })}
        />
      ) : null}

      {method === 'manual_override' ? (
        <ManualOverridePanel
          disabled={busy}
          onConfirm={(overrideReason) =>
            void submit({
              method: 'manual_override',
              confirmedIdentity: true,
              overrideReason,
            })
          }
        />
      ) : null}

      {busy ? (
        <View style={styles.busyRow}>
          <ActivityIndicator color={colors.brand.primary} />
          <Text style={styles.caption}>Submitting verification…</Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.brand.surface,
    flexGrow: 1,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  caption: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  methodRow: {
    gap: spacing.sm,
  },
  methodChip: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  methodChipActive: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  methodLabel: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
  },
  methodLabelActive: {
    color: colors.brand.primary,
  },
  methodBlurb: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: 2,
  },
  methodBlurbActive: {
    color: colors.brand.primary,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
  },
  successTitle: {
    ...typography.title,
    color: colors.brand.primary,
  },
  successBody: {
    ...typography.body,
    color: colors.brand.muted,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
