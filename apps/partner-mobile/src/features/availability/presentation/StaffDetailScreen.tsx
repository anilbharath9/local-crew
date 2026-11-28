import { useEffect, useMemo, useState } from 'react';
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
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { DAY_LABELS, DEFAULT_WORKING_HOURS, type WorkingHours } from '../domain/types';
import {
  AvailabilityApiError,
  fetchTeam,
  updateStaffCoverage,
  updateStaffShifts,
  updateStaffSkills,
  updateStaffStatus,
} from '../infrastructure/availability-api';
import type { AvailabilityStackParamList } from './availability-navigation.types';

type Props = NativeStackScreenProps<AvailabilityStackParamList, 'StaffDetail'>;

export function StaffDetailScreen({ route }: Props) {
  const { staffId } = route.params;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['partner-team'], queryFn: fetchTeam });
  const staff = useMemo(
    () => query.data?.staff.find((s) => s.id === staffId),
    [query.data, staffId],
  );

  const [categoryId, setCategoryId] = useState('');
  const [skillTags, setSkillTags] = useState('');
  const [coverageLabel, setCoverageLabel] = useState('');
  const [assignmentRules, setAssignmentRules] = useState('');
  const [allowReplacements, setAllowReplacements] = useState(true);
  const [shifts, setShifts] = useState<WorkingHours[]>(DEFAULT_WORKING_HOURS);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!staff) return;
    setCoverageLabel(staff.coverage.coverageLabel ?? '');
    setAssignmentRules(staff.coverage.assignmentRules ?? '');
    setAllowReplacements(staff.coverage.allowReplacements);
    if (staff.shifts.length) setShifts(staff.shifts);
    if (staff.skills[0]) {
      setCategoryId(staff.skills[0].categoryId);
      setSkillTags(staff.skills[0].skillTags.join(', '));
    }
  }, [staff]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['partner-team'] });
  };

  const run = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => {
      setError(null);
      setMessage(null);
      await fn();
      await refresh();
      setMessage('Saved');
    },
    onError: (err) => {
      setError(err instanceof AvailabilityApiError ? err.message : 'Update failed');
    },
  });

  if (query.isLoading && !staff) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (!staff) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>Staff member not found</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{staff.fullName}</Text>
      <Text style={styles.subtitle}>
        {staff.phoneE164 ?? 'No phone'} · {staff.status}
      </Text>

      <View style={styles.card}>
        <Text style={styles.section}>Status</Text>
        <View style={styles.statusRow}>
          {(['active', 'inactive', 'suspended'] as const).map((status) => (
            <Pressable
              key={status}
              style={[styles.chip, staff.status === status && styles.chipActive]}
              onPress={() => run.mutate(() => updateStaffStatus(staffId, status))}
            >
              <Text
                style={[styles.chipText, staff.status === status && styles.chipTextActive]}
              >
                {status}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Skills</Text>
        <TextInput
          style={styles.input}
          value={categoryId}
          onChangeText={setCategoryId}
          placeholder="Category UUID"
          placeholderTextColor={colors.brand.muted}
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          value={skillTags}
          onChangeText={setSkillTags}
          placeholder="Skill tags (comma separated)"
          placeholderTextColor={colors.brand.muted}
        />
        <Pressable
          style={styles.button}
          onPress={() =>
            run.mutate(() =>
              updateStaffSkills(staffId, {
                categoryId: categoryId.trim(),
                skillTags: skillTags
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              }),
            )
          }
        >
          <Text style={styles.buttonText}>Save skills</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Shifts</Text>
        {DAY_LABELS.map((label, dayOfWeek) => {
          const row = shifts.find((s) => s.dayOfWeek === dayOfWeek);
          const on = Boolean(row);
          return (
            <View key={label} style={styles.shiftRow}>
              <Text style={styles.day}>{label}</Text>
              <Switch
                value={on}
                onValueChange={(v) => {
                  setShifts((prev) => {
                    if (!v) return prev.filter((s) => s.dayOfWeek !== dayOfWeek);
                    if (prev.some((s) => s.dayOfWeek === dayOfWeek)) return prev;
                    return [
                      ...prev,
                      {
                        dayOfWeek,
                        startTime: '09:00',
                        endTime: '18:00',
                        isAvailable: true,
                      },
                    ];
                  });
                }}
                trackColor={{ true: colors.brand.primary, false: '#C5CCC8' }}
              />
              {on && row ? (
                <Text style={styles.shiftMeta}>
                  {row.startTime}-{row.endTime}
                </Text>
              ) : (
                <Text style={styles.shiftMeta}>Off</Text>
              )}
            </View>
          );
        })}
        <Pressable
          style={styles.button}
          onPress={() => run.mutate(() => updateStaffShifts(staffId, shifts))}
        >
          <Text style={styles.buttonText}>Save shifts</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Coverage & assignment rules</Text>
        <TextInput
          style={styles.input}
          value={coverageLabel}
          onChangeText={setCoverageLabel}
          placeholder="Coverage area label"
          placeholderTextColor={colors.brand.muted}
        />
        <TextInput
          style={[styles.input, styles.multiline]}
          value={assignmentRules}
          onChangeText={setAssignmentRules}
          placeholder="Assignment rules / notes"
          placeholderTextColor={colors.brand.muted}
          multiline
        />
        <View style={styles.replaceRow}>
          <Text style={styles.replaceLabel}>Allow replacements</Text>
          <Switch
            value={allowReplacements}
            onValueChange={setAllowReplacements}
            trackColor={{ true: colors.brand.primary, false: '#C5CCC8' }}
          />
        </View>
        <Pressable
          style={styles.button}
          onPress={() =>
            run.mutate(() =>
              updateStaffCoverage(staffId, {
                coverageLabel: coverageLabel.trim() || undefined,
                assignmentRules: assignmentRules.trim() || undefined,
                allowReplacements,
              }),
            )
          }
        >
          <Text style={styles.buttonText}>Save coverage</Text>
        </Pressable>
      </View>

      {run.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {message ? <Text style={styles.ok}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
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
  },
  title: { ...typography.title, color: colors.brand.ink },
  subtitle: { ...typography.caption, color: colors.brand.muted },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: '#D5DCD8',
  },
  section: { ...typography.body, fontWeight: '700', color: colors.brand.ink },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  chipActive: { borderColor: colors.brand.primary, backgroundColor: '#E7F0EC' },
  chipText: { ...typography.caption, color: colors.brand.muted, fontWeight: '600' },
  chipTextActive: { color: colors.brand.primary },
  input: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.brand.ink,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  shiftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  day: { width: 36, ...typography.body, fontWeight: '600', color: colors.brand.ink },
  shiftMeta: { ...typography.caption, color: colors.brand.muted },
  replaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  replaceLabel: { ...typography.body, color: colors.brand.ink },
  ok: { ...typography.caption, color: colors.brand.primary },
  error: { ...typography.body, color: colors.brand.danger },
});
