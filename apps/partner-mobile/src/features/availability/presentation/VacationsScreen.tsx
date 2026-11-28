import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { VacationWindow } from '../domain/types';
import {
  AvailabilityApiError,
  fetchAvailability,
  updateAvailability,
} from '../infrastructure/availability-api';

export function VacationsScreen() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['partner-availability'], queryFn: fetchAvailability });
  const [vacations, setVacations] = useState<VacationWindow[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data?.vacations) setVacations(query.data.vacations);
  }, [query.data]);

  const save = useMutation({
    mutationFn: () => updateAvailability({ vacations }),
    onSuccess: async (data) => {
      queryClient.setQueryData(['partner-availability'], data);
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof AvailabilityApiError ? err.message : 'Save failed');
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Vacation dates</Text>
      <Text style={styles.subtitle}>Add closed date ranges (YYYY-MM-DD).</Text>

      {vacations.map((v, idx) => (
        <View key={`${v.effectiveFrom}-${v.effectiveTo}-${idx}`} style={styles.row}>
          <Text style={styles.rowText}>
            {v.effectiveFrom} → {v.effectiveTo}
          </Text>
          <Pressable
            onPress={() => setVacations((prev) => prev.filter((_, i) => i !== idx))}
          >
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
      ))}

      <TextInput
        style={styles.input}
        value={from}
        onChangeText={setFrom}
        placeholder="From YYYY-MM-DD"
        placeholderTextColor={colors.brand.muted}
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        value={to}
        onChangeText={setTo}
        placeholder="To YYYY-MM-DD"
        placeholderTextColor={colors.brand.muted}
        autoCapitalize="none"
      />
      <Pressable
        style={styles.secondary}
        onPress={() => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
            setError('Use YYYY-MM-DD for both dates');
            return;
          }
          setError(null);
          setVacations((prev) => [...prev, { effectiveFrom: from, effectiveTo: to }]);
          setFrom('');
          setTo('');
        }}
      >
        <Text style={styles.secondaryText}>Add vacation window</Text>
      </Pressable>

      <Pressable
        style={[styles.button, save.isPending && styles.buttonDisabled]}
        disabled={save.isPending}
        onPress={() => save.mutate()}
      >
        <Text style={styles.buttonText}>{save.isPending ? 'Saving…' : 'Save vacations'}</Text>
      </Pressable>
      {save.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  rowText: { ...typography.body, color: colors.brand.ink },
  remove: { color: colors.brand.danger, fontWeight: '600' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.brand.ink,
  },
  secondary: { alignItems: 'center', paddingVertical: spacing.sm },
  secondaryText: { color: colors.brand.primary, fontWeight: '600' },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  error: { ...typography.body, color: colors.brand.danger },
});
