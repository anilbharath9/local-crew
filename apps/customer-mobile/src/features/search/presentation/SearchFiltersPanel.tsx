import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { PriceBand, SearchFilters } from '../../catalog/domain/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  value: SearchFilters;
  onChange: (next: SearchFilters) => void;
};

const PRICE_OPTIONS: Array<{ id: PriceBand | null; label: string }> = [
  { id: null, label: 'Any' },
  { id: 'budget', label: 'Budget' },
  { id: 'standard', label: 'Standard' },
  { id: 'premium', label: 'Premium' },
];

const RATING_OPTIONS: Array<{ id: number | null; label: string }> = [
  { id: null, label: 'Any' },
  { id: 3, label: '3+' },
  { id: 4, label: '4+' },
  { id: 4.5, label: '4.5+' },
];

const RADIUS_OPTIONS: Array<{ id: number | null; label: string }> = [
  { id: null, label: 'Any' },
  { id: 5, label: '5 km' },
  { id: 10, label: '10 km' },
  { id: 25, label: '25 km' },
];

export function SearchFiltersPanel({ value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Filters</Text>

      <Text style={styles.label}>Subcategory</Text>
      <TextInput
        style={styles.input}
        value={value.subcategory}
        onChangeText={(subcategory) => onChange({ ...value, subcategory })}
        placeholder="e.g. wiring"
        placeholderTextColor={colors.brand.muted}
        accessibilityLabel="Subcategory"
      />

      <Text style={styles.label}>Radius</Text>
      <View style={styles.chips}>
        {RADIUS_OPTIONS.map((option) => {
          const selected = value.radiusKm === option.id;
          return (
            <Pressable
              key={option.label}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => onChange({ ...value, radiusKm: option.id })}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Price band</Text>
      <View style={styles.chips}>
        {PRICE_OPTIONS.map((option) => {
          const selected = value.priceBand === option.id;
          return (
            <Pressable
              key={option.label}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => onChange({ ...value, priceBand: option.id })}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Min rating</Text>
      <View style={styles.chips}>
        {RATING_OPTIONS.map((option) => {
          const selected = value.minRating === option.id;
          return (
            <Pressable
              key={option.label}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => onChange({ ...value, minRating: option.id })}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Language</Text>
      <TextInput
        style={styles.input}
        value={value.language}
        onChangeText={(language) => onChange({ ...value, language })}
        placeholder="e.g. hi, en, te"
        placeholderTextColor={colors.brand.muted}
        autoCapitalize="none"
        accessibilityLabel="Language"
      />

      <Pressable
        style={[styles.verifyToggle, value.verifiedOnly && styles.verifyToggleOn]}
        onPress={() => onChange({ ...value, verifiedOnly: !value.verifiedOnly })}
        accessibilityRole="switch"
        accessibilityState={{ checked: value.verifiedOnly }}
      >
        <Text style={[styles.verifyText, value.verifiedOnly && styles.verifyTextOn]}>
          Verified credentials only
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  heading: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  label: {
    ...typography.caption,
    color: colors.brand.ink,
    marginBottom: spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.brand.ink,
    backgroundColor: '#fff',
    marginBottom: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    backgroundColor: '#fff',
  },
  chipSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  chipText: {
    ...typography.caption,
    color: colors.brand.ink,
  },
  chipTextSelected: {
    color: colors.brand.primary,
    fontWeight: '700',
  },
  verifyToggle: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    padding: spacing.sm + 2,
    backgroundColor: '#fff',
  },
  verifyToggleOn: {
    borderColor: colors.brand.primary,
    backgroundColor: '#E7F0EC',
  },
  verifyText: {
    ...typography.caption,
    color: colors.brand.ink,
  },
  verifyTextOn: {
    color: colors.brand.primary,
    fontWeight: '700',
  },
});
