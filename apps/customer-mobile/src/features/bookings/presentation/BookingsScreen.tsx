import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, radius, shadow, spacing, typography } from '../../../shared/theme/tokens';
import { BrandMark } from '../../../shared/ui/BrandMark';
import { PrimaryButton } from '../../../shared/ui/PrimaryButton';
import { paymentLabelCopy } from '../domain/types';
import {
  BookingsApiError,
  fetchCustomerBookings,
  fetchCustomerLeads,
} from '../infrastructure/bookings-api';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function BookingsScreen() {
  const navigation = useNavigation<RootNav>();
  const insets = useSafeAreaInsets();
  const authStatus = useAppSelector((state) => state.auth.status);
  const authenticated = authStatus === 'authenticated';

  const leadsQuery = useQuery({
    queryKey: ['customer', 'leads'],
    queryFn: fetchCustomerLeads,
    enabled: authenticated,
  });

  const bookingsQuery = useQuery({
    queryKey: ['customer', 'bookings'],
    queryFn: fetchCustomerBookings,
    enabled: authenticated,
  });

  if (!authenticated) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
        <BrandMark size={64} showWordmark />
        <Text style={styles.title}>Your bookings</Text>
        <Text style={styles.body}>
          Sign in to see requests, appointment status, and messages with professionals.
        </Text>
        <PrimaryButton
          label="Sign in"
          onPress={() => navigation.navigate('Auth', { screen: 'RequestOtp' })}
        />
      </View>
    );
  }

  const loading = leadsQuery.isLoading || bookingsQuery.isLoading;
  const error =
    (leadsQuery.error instanceof BookingsApiError && leadsQuery.error.message) ||
    (bookingsQuery.error instanceof BookingsApiError && bookingsQuery.error.message) ||
    null;

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={[styles.listContent, { paddingTop: insets.top + spacing.md }]}
      data={bookingsQuery.data ?? []}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View>
          <Text style={styles.title}>Activity</Text>
          <Text style={styles.subtitle}>Requests and bookings update while the app is open.</Text>

          {loading ? (
            <ActivityIndicator color={colors.brand.primary} style={styles.loader} />
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Text style={styles.section}>Leads</Text>
          {(leadsQuery.data ?? []).length === 0 && !leadsQuery.isLoading ? (
            <Text style={styles.empty}>No leads yet.</Text>
          ) : null}
          {(leadsQuery.data ?? []).map((lead) => (
            <View key={lead.id} style={styles.card}>
              <Text style={styles.cardTitle}>
                {lead.category?.displayName ?? 'Service lead'}
              </Text>
              <Text style={styles.cardMeta}>Status: {lead.status}</Text>
              <Pressable
                style={styles.chatLink}
                onPress={() =>
                  navigation.navigate('Chat', {
                    leadId: lead.id,
                    title: lead.category?.displayName ?? 'Lead chat',
                  })
                }
              >
                <Text style={styles.chatLinkText}>Open chat</Text>
              </Pressable>
            </View>
          ))}

          <Text style={[styles.section, styles.sectionSpaced]}>Bookings</Text>
          {(bookingsQuery.data ?? []).length === 0 && !bookingsQuery.isLoading ? (
            <Text style={styles.empty}>No bookings yet.</Text>
          ) : null}
        </View>
      }
      renderItem={({ item }) => {
        const payment = paymentLabelCopy(item.paymentStatus);
        return (
          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('BookingTimeline', { bookingId: item.id })}
          >
            <Text style={styles.cardTitle}>
              {item.category?.displayName ?? 'Booking'}
            </Text>
            <Text style={styles.cardMeta}>Status: {item.status}</Text>
            <Text style={styles.cardMeta}>{payment.title}</Text>
            {item.paymentStatus?.paymentStatus === 'declared_paid' ? (
              <Text style={styles.declaredNote}>{payment.detail}</Text>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  list: {
    flex: 1,
    backgroundColor: colors.brand.surface,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginTop: spacing.lg,
  },
  subtitle: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
  },
  section: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  sectionSpaced: {
    marginTop: spacing.lg,
  },
  loader: {
    marginVertical: spacing.md,
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginBottom: spacing.sm,
  },
  empty: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.sm,
  },
  card: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.brand.white,
    ...shadow.card,
  },
  cardTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
  },
  cardMeta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: 2,
  },
  declaredNote: {
    ...typography.caption,
    color: colors.brand.danger,
    marginTop: spacing.xs,
  },
  chatLink: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
  },
  chatLinkText: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '700',
  },
});
