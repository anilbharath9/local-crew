import { useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import {
  AvailabilityApiError,
  fetchAvailability,
  updateAvailability,
} from '../infrastructure/availability-api';
import type { AvailabilityStackParamList } from './availability-navigation.types';

type Props = NativeStackScreenProps<AvailabilityStackParamList, 'AvailabilityHome'>;

export function AvailabilityHomeScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['partner-availability'],
    queryFn: fetchAvailability,
  });

  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query]),
  );

  const toggle = useMutation({
    mutationFn: (acceptingNewJobs: boolean) => updateAvailability({ acceptingNewJobs }),
    onSuccess: async (data) => {
      queryClient.setQueryData(['partner-availability'], data);
    },
  });

  const data = query.data;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Availability</Text>
      <Text style={styles.subtitle}>
        Control when you receive leads. Separate from On Duty GPS/notification state.
      </Text>

      {query.isLoading && !data ? (
        <ActivityIndicator color={colors.brand.primary} style={{ marginTop: spacing.lg }} />
      ) : null}

      {data ? (
        <>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Accepting new jobs</Text>
                <Text style={styles.cardHint}>
                  {data.acceptingNewJobs
                    ? 'You can receive new leads'
                    : 'New leads are paused'}
                </Text>
              </View>
              <Switch
                value={data.acceptingNewJobs}
                onValueChange={(v) => toggle.mutate(v)}
                disabled={toggle.isPending}
                trackColor={{ true: colors.brand.primary, false: '#C5CCC8' }}
              />
            </View>
            {data.nextFreeTime ? (
              <Text style={styles.meta}>
                Next free window (from schedule): {new Date(data.nextFreeTime).toLocaleString()}
              </Text>
            ) : (
              <Text style={styles.meta}>Next free time shown after working hours are saved.</Text>
            )}
          </View>

          <NavRow label="Working hours" onPress={() => navigation.navigate('WorkingHours')} />
          <NavRow label="Vacation dates" onPress={() => navigation.navigate('Vacations')} />
          <NavRow label="Locality & radius" onPress={() => navigation.navigate('Locality')} />
          {data.partnerType === 'organization' ? (
            <NavRow label="Staff roster" onPress={() => navigation.navigate('TeamRoster')} />
          ) : (
            <Text style={styles.orgHint}>
              Staff roster appears for organization partner accounts.
            </Text>
          )}
        </>
      ) : null}

      {query.error || toggle.error ? (
        <Text style={styles.error}>
          {(query.error ?? toggle.error) instanceof AvailabilityApiError ||
          (query.error ?? toggle.error) instanceof Error
            ? ((query.error ?? toggle.error) as Error).message
            : 'Failed to load availability'}
        </Text>
      ) : null}
    </View>
  );
}

function NavRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.navRow} onPress={onPress}>
      <Text style={styles.navLabel}>{label}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  subtitle: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: '#D5DCD8',
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
  },
  cardHint: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  navRow: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  navLabel: {
    ...typography.body,
    fontWeight: '600',
    color: colors.brand.ink,
  },
  chevron: {
    fontSize: 22,
    color: colors.brand.muted,
  },
  orgHint: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.sm,
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
    marginTop: spacing.sm,
  },
});
