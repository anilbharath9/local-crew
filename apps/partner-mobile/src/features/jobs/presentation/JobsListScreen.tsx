import { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { formatPaiseAsInr, type PartnerBooking } from '../domain/types';
import { fetchPartnerJobs } from '../infrastructure/jobs-api';
import type { JobsStackParamList } from './jobs-navigation.types';

export function JobsListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<JobsStackParamList>>();
  const query = useQuery({
    queryKey: ['partner-jobs'],
    queryFn: fetchPartnerJobs,
  });

  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query]),
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Jobs</Text>
      <Text style={styles.subtitle}>Active and recent bookings assigned to you.</Text>

      {query.isLoading ? (
        <ActivityIndicator color={colors.brand.primary} style={{ marginTop: spacing.lg }} />
      ) : null}

      {query.error ? (
        <Text style={styles.error}>
          {query.error instanceof Error ? query.error.message : 'Failed to load jobs'}
        </Text>
      ) : null}

      <FlatList
        data={query.data ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.brand.primary}
          />
        }
        ListEmptyComponent={
          query.isLoading ? undefined : (
            <Text style={styles.empty}>No active jobs yet. Accepted leads become jobs here.</Text>
          )
        }
        renderItem={({ item }) => (
          <JobRow
            booking={item}
            onPress={() => navigation.navigate('ActiveJob', { bookingId: item.id })}
          />
        )}
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

function JobRow({ booking, onPress }: { booking: PartnerBooking; onPress: () => void }) {
  const category = booking.category?.name ?? booking.category?.slug ?? 'Service';
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <View style={styles.rowTop}>
        <Text style={styles.rowTitle}>{category}</Text>
        <Text style={styles.badge}>{booking.status.replace(/_/g, ' ')}</Text>
      </View>
      <Text style={styles.rowMeta}>
        {formatPaiseAsInr(booking.agreedRatePaise)} · {booking.id.slice(0, 8)}…
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  subtitle: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  row: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    flex: 1,
  },
  badge: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  rowMeta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.xs,
  },
  empty: {
    ...typography.body,
    color: colors.brand.muted,
    marginTop: spacing.lg,
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
    marginBottom: spacing.sm,
  },
});
