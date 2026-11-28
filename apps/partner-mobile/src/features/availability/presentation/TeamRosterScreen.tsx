import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import {
  AvailabilityApiError,
  createStaff,
  fetchTeam,
} from '../infrastructure/availability-api';
import type { AvailabilityStackParamList } from './availability-navigation.types';

type Props = NativeStackScreenProps<AvailabilityStackParamList, 'TeamRoster'>;

export function TeamRosterScreen({ navigation }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['partner-team'], queryFn: fetchTeam });

  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query]),
  );

  const add = useMutation({
    mutationFn: () => createStaff({ fullName: name.trim(), phoneE164: phone.trim() || undefined }),
    onSuccess: async () => {
      setName('');
      setPhone('');
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['partner-team'] });
    },
    onError: (err) => {
      setError(err instanceof AvailabilityApiError ? err.message : 'Could not add staff');
    },
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Staff roster</Text>
      <Text style={styles.subtitle}>Manage skills, shifts, and coverage for your team.</Text>

      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Full name"
        placeholderTextColor={colors.brand.muted}
      />
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={setPhone}
        placeholder="Phone +91… (optional)"
        placeholderTextColor={colors.brand.muted}
        keyboardType="phone-pad"
      />
      <Pressable
        style={[styles.button, (!name.trim() || add.isPending) && styles.buttonDisabled]}
        disabled={!name.trim() || add.isPending}
        onPress={() => add.mutate()}
      >
        <Text style={styles.buttonText}>{add.isPending ? 'Adding…' : 'Add staff'}</Text>
      </Pressable>

      {query.isLoading ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={query.data?.staff ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}
        ListEmptyComponent={
          query.isLoading ? undefined : (
            <Text style={styles.empty}>No staff yet. Add your first team member.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('StaffDetail', { staffId: item.id })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{item.fullName}</Text>
              <Text style={styles.rowMeta}>
                {item.status} · {item.skills.length} skill set(s) · {item.shifts.length} shift(s)
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { ...typography.title, color: colors.brand.ink },
  subtitle: { ...typography.caption, color: colors.brand.muted, marginBottom: spacing.sm },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.brand.ink,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  row: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#D5DCD8',
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowTitle: { ...typography.body, fontWeight: '700', color: colors.brand.ink },
  rowMeta: { ...typography.caption, color: colors.brand.muted, marginTop: 2 },
  chevron: { fontSize: 22, color: colors.brand.muted },
  empty: { ...typography.body, color: colors.brand.muted, marginTop: spacing.md },
  error: { ...typography.body, color: colors.brand.danger },
});
