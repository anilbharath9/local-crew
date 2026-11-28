import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { DeclaredPaymentMethod } from '../domain/types';
import { declarePayment, JobsApiError } from '../infrastructure/jobs-api';
import type { JobsStackParamList } from './jobs-navigation.types';

type Props = NativeStackScreenProps<JobsStackParamList, 'DeclarePayment'>;

const METHODS: { id: DeclaredPaymentMethod; label: string; blurb: string }[] = [
  { id: 'cash', label: 'Cash', blurb: 'Collected cash on site' },
  { id: 'upi_offline', label: 'UPI (offline)', blurb: 'Customer paid via UPI outside the app' },
  { id: 'card_offline', label: 'Card (offline)', blurb: 'POS / card machine outside the app' },
];

export function DeclarePaymentScreen({ route, navigation }: Props) {
  const { bookingId } = route.params;
  const [method, setMethod] = useState<DeclaredPaymentMethod>('cash');
  const [resultLabel, setResultLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => declarePayment(bookingId, { paymentMethod: method }),
    onSuccess: async (data) => {
      const label =
        data.paymentStatus?.displayLabel ??
        data.paymentStatus?.confirmationLabel ??
        'declared_paid';
      setResultLabel(label);
      await queryClient.invalidateQueries({ queryKey: ['booking', bookingId] });
      await queryClient.invalidateQueries({ queryKey: ['partner-jobs'] });
    },
    onError: (err) => {
      setError(err instanceof JobsApiError ? err.message : 'Declare payment failed');
    },
  });

  if (resultLabel) {
    return (
      <View style={styles.centered}>
        <Text style={styles.successTitle}>Declared paid</Text>
        <Text style={styles.body}>
          Status: {resultLabel.replace(/_/g, ' ')}. This is partner-reported only — not
          gateway-confirmed.
        </Text>
        <Pressable
          style={styles.button}
          onPress={() => navigation.navigate('ActiveJob', { bookingId })}
        >
          <Text style={styles.buttonText}>Back to job</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mark paid</Text>
      <Text style={styles.body}>
        Record cash or offline collection. Shown as Declared paid — never as gateway-confirmed.
      </Text>

      {METHODS.map((item) => {
        const active = method === item.id;
        return (
          <Pressable
            key={item.id}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => setMethod(item.id)}
            disabled={mutation.isPending}
          >
            <Text style={[styles.chipLabel, active && styles.chipLabelActive]}>{item.label}</Text>
            <Text style={styles.chipBlurb}>{item.blurb}</Text>
          </Pressable>
        );
      })}

      <Pressable
        style={[styles.button, mutation.isPending && styles.buttonDisabled]}
        disabled={mutation.isPending}
        onPress={() => {
          setError(null);
          mutation.mutate();
        }}
      >
        <Text style={styles.buttonText}>
          {mutation.isPending ? 'Saving…' : 'Declare payment'}
        </Text>
      </Pressable>

      {mutation.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    gap: spacing.md,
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
  body: {
    ...typography.body,
    color: colors.brand.muted,
  },
  chip: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  chipActive: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  chipLabel: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
  },
  chipLabelActive: {
    color: colors.brand.primary,
  },
  chipBlurb: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: 2,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  successTitle: {
    ...typography.title,
    color: colors.brand.primary,
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
  },
});
