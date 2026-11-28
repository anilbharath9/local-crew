import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackParamList } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { paymentLabelCopy } from '../domain/types';
import {
  BookingsApiError,
  fetchCustomerBooking,
  transitionCustomerBooking,
} from '../infrastructure/bookings-api';

type Props = NativeStackScreenProps<RootStackParamList, 'BookingTimeline'>;

export function BookingTimelineScreen({ route, navigation }: Props) {
  const { bookingId } = route.params;
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['customer', 'booking', bookingId],
    queryFn: () => fetchCustomerBooking(bookingId),
  });

  const confirm = useMutation({
    mutationFn: () =>
      transitionCustomerBooking(
        bookingId,
        'CUSTOMER_CONFIRMED',
        'customer_confirmed_completion',
        `confirm-${bookingId}-${Date.now()}`,
      ),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['customer', 'booking', bookingId] });
      await queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
    },
    onError: (err) => {
      setActionError(err instanceof BookingsApiError ? err.message : 'Confirm failed.');
    },
  });

  if (query.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (query.isError || !query.data) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>
          {query.error instanceof BookingsApiError
            ? query.error.message
            : 'Unable to load booking.'}
        </Text>
      </View>
    );
  }

  const booking = query.data;
  const payment = paymentLabelCopy(booking.paymentStatus);
  const events = [...(booking.statusEvents ?? [])].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>{booking.category?.displayName ?? 'Booking'}</Text>
      <Text style={styles.title}>Timeline</Text>
      <Text style={styles.body}>Current status: {booking.status}</Text>

      <Pressable
        style={styles.chatButton}
        onPress={() =>
          navigation.navigate('Chat', {
            bookingId,
            title: booking.category?.displayName ?? 'Booking chat',
          })
        }
      >
        <Text style={styles.chatButtonText}>Chat with partner</Text>
      </Pressable>

      {booking.status === 'SERVICE_MARKED_COMPLETE' ? (
        <Pressable
          style={[styles.confirmButton, confirm.isPending && styles.confirmDisabled]}
          disabled={confirm.isPending}
          onPress={() => confirm.mutate()}
        >
          <Text style={styles.confirmButtonText}>
            {confirm.isPending ? 'Confirming…' : 'Confirm completion'}
          </Text>
        </Pressable>
      ) : null}
      {actionError ? <Text style={styles.errorInline}>{actionError}</Text> : null}

      <View
        style={[
          styles.paymentCard,
          booking.paymentStatus?.paymentStatus === 'declared_paid' && styles.paymentDeclared,
          booking.paymentStatus?.paymentStatus === 'payment_confirmed_by_gateway' &&
            styles.paymentGateway,
        ]}
      >
        <Text style={styles.paymentTitle}>{payment.title}</Text>
        <Text style={styles.paymentDetail}>{payment.detail}</Text>
        {booking.paymentStatus?.paymentMethod ? (
          <Text style={styles.paymentMeta}>Method: {booking.paymentStatus.paymentMethod}</Text>
        ) : null}
      </View>

      <Text style={styles.section}>Status history</Text>
      {events.length === 0 ? (
        <Text style={styles.empty}>No timeline events yet. Updates appear in real time.</Text>
      ) : (
        events.map((event) => (
          <View key={event.id} style={styles.event}>
            <Text style={styles.eventState}>{event.toState}</Text>
            <Text style={styles.eventMeta}>
              {event.fromState ? `${event.fromState} → ` : ''}
              {new Date(event.createdAt).toLocaleString()}
            </Text>
            {event.reason ? <Text style={styles.eventMeta}>{event.reason}</Text> : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  container: {
    padding: spacing.lg,
    backgroundColor: colors.brand.surface,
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
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  chatButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  chatButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  confirmButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand.accent,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  confirmButtonText: {
    color: colors.brand.ink,
    fontWeight: '700',
  },
  confirmDisabled: { opacity: 0.6 },
  errorInline: {
    ...typography.caption,
    color: colors.brand.danger,
    marginBottom: spacing.md,
  },
  paymentCard: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.lg,
    backgroundColor: '#fff',
  },
  paymentDeclared: {
    borderColor: '#B45309',
    backgroundColor: '#FFF7ED',
  },
  paymentGateway: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  paymentTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    marginBottom: spacing.xs,
  },
  paymentDetail: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  paymentMeta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.xs,
  },
  section: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  empty: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  event: {
    borderLeftWidth: 3,
    borderLeftColor: colors.brand.primary,
    paddingLeft: spacing.md,
    marginBottom: spacing.md,
  },
  eventState: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
  },
  eventMeta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: 2,
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
  },
});
