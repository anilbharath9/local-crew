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

import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { BookingsApiError, createCustomerBooking } from '../infrastructure/bookings-api';

type Props = NativeStackScreenProps<RootStackParamList, 'BookingCreate'>;

function newIdempotencyKey(): string {
  return `booking-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function BookingCreateScreen({ route, navigation }: Props) {
  const {
    partnerId,
    listingId,
    partnerDisplayName,
    categoryId,
    categorySlug,
    categoryName,
    pricingLabel,
  } = route.params;
  const user = useAppSelector((s) => s.auth.user);

  const [rateRupees, setRateRupees] = useState('999');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    const rupees = Number(rateRupees);
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setError('Enter a valid agreed rate in INR.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const booking = await createCustomerBooking(
        {
          partnerId,
          categoryId,
          agreedRatePaise: Math.round(rupees * 100),
          agreedTerms: {
            source: 'customer_app_direct',
            listingId,
            categorySlug,
            pricingLabel: pricingLabel ?? null,
          },
          customerSnapshot: {
            userId: user?.id ?? null,
            phoneMasked: user?.phoneE164
              ? `******${user.phoneE164.slice(-4)}`
              : null,
          },
          partnerSnapshot: {
            partnerId,
            displayName: partnerDisplayName,
            listingId,
          },
          scheduledStart: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        },
        newIdempotencyKey(),
      );

      navigation.replace('BookingTimeline', { bookingId: booking.id });
    } catch (err) {
      setError(err instanceof BookingsApiError ? err.message : 'Booking failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>{categoryName}</Text>
      <Text style={styles.title}>Book {partnerDisplayName}</Text>
      <Text style={styles.body}>
        Confirm a direct booking request. Live GPS tracking for car/ambulance stays deferred
        until the GPS cost hold is lifted.
      </Text>
      {pricingLabel ? <Text style={styles.meta}>Listed: {pricingLabel}</Text> : null}

      <Text style={styles.label}>Agreed rate (INR)</Text>
      <TextInput
        style={styles.input}
        value={rateRupees}
        onChangeText={setRateRupees}
        keyboardType="decimal-pad"
        editable={!busy}
        placeholderTextColor={colors.brand.muted}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        style={[styles.button, busy && styles.disabled]}
        disabled={busy}
        onPress={() => void onSubmit()}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Request booking</Text>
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
  },
  eyebrow: {
    ...typography.caption,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  title: { ...typography.title, color: colors.brand.ink, marginBottom: spacing.sm },
  body: { ...typography.body, color: colors.brand.muted, marginBottom: spacing.md },
  meta: { ...typography.caption, color: colors.brand.muted, marginBottom: spacing.md },
  label: { ...typography.caption, color: colors.brand.ink, marginBottom: spacing.xs },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: '#fff',
    color: colors.brand.ink,
    marginBottom: spacing.md,
  },
  error: { ...typography.caption, color: colors.brand.danger, marginBottom: spacing.sm },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.7 },
});
