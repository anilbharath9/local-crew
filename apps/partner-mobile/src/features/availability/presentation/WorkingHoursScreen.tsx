import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { DAY_LABELS, DEFAULT_WORKING_HOURS, type WorkingHours } from '../domain/types';
import {
  AvailabilityApiError,
  fetchAvailability,
  updateAvailability,
} from '../infrastructure/availability-api';

export function WorkingHoursScreen() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['partner-availability'], queryFn: fetchAvailability });
  const [hours, setHours] = useState<WorkingHours[]>(DEFAULT_WORKING_HOURS);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data?.workingHours?.length) {
      setHours(query.data.workingHours);
    }
  }, [query.data]);

  const save = useMutation({
    mutationFn: () => updateAvailability({ workingHours: hours }),
    onSuccess: async (data) => {
      queryClient.setQueryData(['partner-availability'], data);
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof AvailabilityApiError ? err.message : 'Save failed');
    },
  });

  const upsertDay = (dayOfWeek: number, patch: Partial<WorkingHours>) => {
    setHours((prev) => {
      const existing = prev.find((h) => h.dayOfWeek === dayOfWeek);
      if (!existing) {
        return [
          ...prev,
          {
            dayOfWeek,
            startTime: '09:00',
            endTime: '18:00',
            isAvailable: true,
            ...patch,
          },
        ];
      }
      return prev.map((h) => (h.dayOfWeek === dayOfWeek ? { ...h, ...patch } : h));
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Working hours</Text>
      <Text style={styles.subtitle}>Set weekly windows. Times use 24h HH:mm.</Text>

      {DAY_LABELS.map((label, dayOfWeek) => {
        const row = hours.find((h) => h.dayOfWeek === dayOfWeek) ?? {
          dayOfWeek,
          startTime: '09:00',
          endTime: '18:00',
          isAvailable: false,
        };
        const on = row.isAvailable !== false && hours.some((h) => h.dayOfWeek === dayOfWeek);
        return (
          <View key={label} style={styles.row}>
            <View style={styles.dayCol}>
              <Text style={styles.day}>{label}</Text>
              <Switch
                value={on}
                onValueChange={(v) => {
                  if (!v) {
                    setHours((prev) => prev.filter((h) => h.dayOfWeek !== dayOfWeek));
                  } else {
                    upsertDay(dayOfWeek, { isAvailable: true });
                  }
                }}
                trackColor={{ true: colors.brand.primary, false: '#C5CCC8' }}
              />
            </View>
            {on ? (
              <View style={styles.times}>
                <TextInput
                  style={styles.input}
                  value={row.startTime}
                  onChangeText={(startTime) => upsertDay(dayOfWeek, { startTime })}
                  placeholder="09:00"
                  placeholderTextColor={colors.brand.muted}
                />
                <Text style={styles.to}>to</Text>
                <TextInput
                  style={styles.input}
                  value={row.endTime}
                  onChangeText={(endTime) => upsertDay(dayOfWeek, { endTime })}
                  placeholder="18:00"
                  placeholderTextColor={colors.brand.muted}
                />
              </View>
            ) : (
              <Text style={styles.off}>Off</Text>
            )}
          </View>
        );
      })}

      <Pressable
        style={[styles.button, save.isPending && styles.buttonDisabled]}
        disabled={save.isPending}
        onPress={() => save.mutate()}
      >
        <Text style={styles.buttonText}>{save.isPending ? 'Saving…' : 'Save hours'}</Text>
      </Pressable>
      {save.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {save.isSuccess ? <Text style={styles.ok}>Saved.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.brand.surface,
    flexGrow: 1,
  },
  title: { ...typography.title, color: colors.brand.ink },
  subtitle: { ...typography.caption, color: colors.brand.muted, marginBottom: spacing.sm },
  row: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D5DCD8',
    gap: spacing.sm,
  },
  dayCol: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  day: { ...typography.body, fontWeight: '700', color: colors.brand.ink },
  times: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minWidth: 72,
    textAlign: 'center',
    color: colors.brand.ink,
  },
  to: { ...typography.caption, color: colors.brand.muted },
  off: { ...typography.caption, color: colors.brand.muted },
  button: {
    marginTop: spacing.md,
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  error: { ...typography.body, color: colors.brand.danger },
  ok: { ...typography.caption, color: colors.brand.primary },
});
