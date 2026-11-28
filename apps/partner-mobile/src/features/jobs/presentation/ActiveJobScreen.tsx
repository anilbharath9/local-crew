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
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { useWorkSessionTimer } from '../application/useWorkSessionTimer';
import {
  enRouteApplicable,
  formatDuration,
  formatPaiseAsInr,
  openWorkSession,
} from '../domain/types';
import {
  fetchBooking,
  JobsApiError,
  startWorkSession,
  stopWorkSession,
  transitionBooking,
} from '../infrastructure/jobs-api';
import type { JobsStackParamList } from './jobs-navigation.types';

type Props = NativeStackScreenProps<JobsStackParamList, 'ActiveJob'>;

export function ActiveJobScreen({ route, navigation }: Props) {
  const { bookingId } = route.params;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => fetchBooking(bookingId),
  });

  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query]),
  );

  const booking = query.data;
  const elapsed = useWorkSessionTimer(booking);
  const open = booking ? openWorkSession(booking) : null;
  const categorySlug = booking?.category?.slug;
  const showEnRoute = booking?.status === 'ASSIGNED' && enRouteApplicable(categorySlug);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['booking', bookingId] });
    await queryClient.invalidateQueries({ queryKey: ['partner-jobs'] });
  };

  const run = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => {
      setError(null);
      const result = await action();
      if (
        result &&
        typeof result === 'object' &&
        'queued' in result &&
        (result as { queued?: boolean }).queued === true
      ) {
        setError((result as { message?: string }).message ?? 'Saved offline — will sync later');
        return;
      }
      await refresh();
    },
    onError: (err) => {
      setError(err instanceof JobsApiError ? err.message : 'Action failed');
    },
  });

  if (query.isLoading && !booking) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>{error ?? 'Booking not found'}</Text>
      </View>
    );
  }

  const paymentLabel =
    booking.paymentStatus?.displayLabel ??
    booking.paymentStatus?.confirmationLabel ??
    'unpaid';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{booking.category?.name ?? booking.category?.slug ?? 'Job'}</Text>
      <Text style={styles.meta}>
        {formatPaiseAsInr(booking.agreedRatePaise)} · {booking.id.slice(0, 8)}…
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Status</Text>
        <Text style={styles.statusValue}>{booking.status.replace(/_/g, ' ')}</Text>
        <Text style={styles.payment}>Payment: {paymentLabel.replace(/_/g, ' ')}</Text>
      </View>

      {(booking.status === 'ARRIVED' ||
        booking.status === 'IN_PROGRESS' ||
        open ||
        closedHasTime(booking)) && (
        <View style={styles.timerCard}>
          <Text style={styles.timerLabel}>Work session</Text>
          <Text style={styles.timerValue}>{formatDuration(elapsed)}</Text>
          <Text style={styles.timerHint}>
            {open ? 'Running' : 'Paused / stopped'} — pause stops the server session; resume starts a new one.
          </Text>
        </View>
      )}

      <View style={styles.actions}>
        <ActionButton
          label="Chat with customer"
          disabled={false}
          onPress={() =>
            navigation.navigate('Chat', {
              bookingId,
              title: 'Job chat',
            })
          }
        />

        {showEnRoute ? (
          <ActionButton
            label="En route"
            disabled={run.isPending}
            onPress={() =>
              run.mutate(() => transitionBooking(bookingId, 'EN_ROUTE', 'partner_en_route'))
            }
          />
        ) : null}

        {booking.status === 'ASSIGNED' || booking.status === 'EN_ROUTE' ? (
          <ActionButton
            label="Verify arrival"
            disabled={run.isPending}
            onPress={() => navigation.navigate('ArrivalVerify', { bookingId })}
          />
        ) : null}

        {(booking.status === 'ARRIVED' || booking.status === 'IN_PROGRESS') && !open ? (
          <ActionButton
            label={booking.status === 'ARRIVED' ? 'Start work' : 'Resume work'}
            disabled={run.isPending}
            onPress={() => run.mutate(() => startWorkSession(bookingId))}
          />
        ) : null}

        {open ? (
          <ActionButton
            label="Pause"
            disabled={run.isPending}
            onPress={() => run.mutate(() => stopWorkSession(bookingId, open.id, 'pause'))}
          />
        ) : null}

        {booking.status === 'IN_PROGRESS' ? (
          <ActionButton
            label="Capture completion proof"
            disabled={run.isPending}
            onPress={() => navigation.navigate('CompletionProof', { bookingId })}
          />
        ) : null}

        {booking.status === 'IN_PROGRESS' ? (
          <ActionButton
            label="Mark service complete"
            disabled={run.isPending}
            onPress={() =>
              run.mutate(async () => {
                if (open) {
                  await stopWorkSession(bookingId, open.id, 'complete');
                }
                await transitionBooking(bookingId, 'SERVICE_MARKED_COMPLETE', 'partner_complete');
              })
            }
          />
        ) : null}

        {booking.status === 'SERVICE_MARKED_COMPLETE' ||
        booking.status === 'CUSTOMER_CONFIRMED' ||
        booking.status === 'IN_PROGRESS' ? (
          <ActionButton
            label="Mark paid (cash / offline)"
            disabled={run.isPending}
            onPress={() => navigation.navigate('DeclarePayment', { bookingId })}
          />
        ) : null}
      </View>

      {run.isPending ? (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.brand.primary} />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {query.error ? (
        <Text style={styles.error}>
          {query.error instanceof Error ? query.error.message : 'Failed to load booking'}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function closedHasTime(booking: { workSessions?: { endedAt?: string | null; durationSeconds?: number | null }[] }) {
  return (booking.workSessions ?? []).some(
    (s) => s.endedAt && typeof s.durationSeconds === 'number' && s.durationSeconds > 0,
  );
}

function ActionButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      style={[styles.button, disabled && styles.buttonDisabled]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.xs,
  },
  statusLabel: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  statusValue: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.primary,
    textTransform: 'capitalize',
  },
  payment: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.xs,
  },
  timerCard: {
    backgroundColor: colors.brand.primary,
    borderRadius: 12,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  timerLabel: {
    ...typography.caption,
    color: '#C8D9D1',
  },
  timerValue: {
    fontSize: 40,
    fontWeight: '700',
    color: '#fff',
    fontVariant: ['tabular-nums'],
  },
  timerHint: {
    ...typography.caption,
    color: '#C8D9D1',
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  busy: {
    alignItems: 'center',
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
  },
});
