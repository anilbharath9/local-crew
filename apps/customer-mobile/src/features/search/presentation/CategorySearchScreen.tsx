import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { CatalogApiError, searchProviders } from '../../catalog/infrastructure/catalog-api';
import type { ProviderSearchResult, SearchFilters, SearchLocation } from '../../catalog/domain/types';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { DEFAULT_FILTERS, DEFAULT_LOCATION } from '../application/search-defaults';
import { LocationPicker } from './LocationPicker';
import { PartnerActionSheet } from './PartnerActionSheet';
import { ProviderResultCard } from './ProviderResultCard';
import { SearchFiltersPanel } from './SearchFiltersPanel';

type Props = NativeStackScreenProps<RootStackParamList, 'CategorySearch'>;

export function CategorySearchScreen({ route }: Props) {
  const { categoryId, categorySlug, categoryName } = route.params;
  const [location, setLocation] = useState<SearchLocation>(DEFAULT_LOCATION);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [showLocation, setShowLocation] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<ProviderSearchResult | null>(null);
  const serviceTitle = categoryName.replace(/^\[DEMO\]\s*/i, '');

  const searchQuery = useQuery({
    queryKey: ['search', 'providers', categorySlug, location, filters],
    queryFn: () =>
      searchProviders({
        category: categorySlug,
        location,
        subcategory: filters.subcategory.trim() || undefined,
        radiusKm: filters.radiusKm,
        priceBand: filters.priceBand,
        minRating: filters.minRating,
        verifiedOnly: filters.verifiedOnly,
        language: filters.language,
        limit: 20,
      }),
  });

  return (
    <View style={styles.container}>
      <FlatList
        data={searchQuery.data?.results ?? []}
        keyExtractor={(item) => item.listingId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <Text style={styles.title}>{serviceTitle}</Text>
            <Text style={styles.subtitle}>Partners near you. Tap one to call, request a callback, or book.</Text>

            {categorySlug === 'ambulance' ? (
              <View style={styles.emergencyBanner}>
                <Text style={styles.emergencyTitle}>Emergency? Call 112 / 108</Text>
                <View style={styles.emergencyRow}>
                  <Pressable style={styles.emergencyButton} onPress={() => Linking.openURL('tel:112')}>
                    <Text style={styles.emergencyButtonText}>112</Text>
                  </Pressable>
                  <Pressable style={styles.emergencyButton} onPress={() => Linking.openURL('tel:108')}>
                    <Text style={styles.emergencyButtonText}>108</Text>
                  </Pressable>
                </View>
                <Text style={styles.emergencyHint}>
                  Always available without login. Private numbers are for inquiry only.
                </Text>
              </View>
            ) : null}

            <Pressable
              style={styles.placeRow}
              onPress={() => setShowLocation((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel="Change location"
            >
              <Text style={styles.placeText}>Near {location.label}</Text>
              <Text style={styles.placeAction}>{showLocation ? 'Hide' : 'Change'}</Text>
            </Pressable>
            {showLocation ? <LocationPicker value={location} onChange={setLocation} /> : null}

            <Pressable style={styles.filterToggle} onPress={() => setShowFilters((p) => !p)}>
              <Text style={styles.filterToggleText}>
                {showFilters ? 'Hide filters' : 'Show filters'}
              </Text>
            </Pressable>

            {showFilters ? (
              <SearchFiltersPanel value={filters} onChange={setFilters} />
            ) : null}

            {searchQuery.isLoading ? (
              <ActivityIndicator color={colors.brand.primary} style={styles.loader} />
            ) : null}

            {searchQuery.isError ? (
              <Text style={styles.error}>
                {searchQuery.error instanceof CatalogApiError
                  ? searchQuery.error.message
                  : 'Search failed.'}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !searchQuery.isLoading ? (
            <Text style={styles.empty}>No providers found for this category.</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <ProviderResultCard
            item={item}
            onPress={() => setSelected(item)}
          />
        )}
      />
      <PartnerActionSheet
        partner={selected}
        categoryId={categoryId}
        categorySlug={categorySlug}
        categoryName={serviceTitle}
        onClose={() => setSelected(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  emergencyBanner: {
    backgroundColor: '#1B1B1B',
    padding: spacing.md,
    borderRadius: 8,
    marginBottom: spacing.md,
  },
  emergencyTitle: {
    ...typography.body,
    color: '#FFFFFF',
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  emergencyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  emergencyButton: {
    flex: 1,
    backgroundColor: '#C62828',
    paddingVertical: spacing.sm,
    borderRadius: 6,
    alignItems: 'center',
  },
  emergencyButtonText: {
    ...typography.title,
    color: '#FFFFFF',
  },
  emergencyHint: {
    ...typography.caption,
    color: '#F0F0F0',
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
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: spacing.md,
  },
  placeText: {
    color: colors.brand.ink,
    fontWeight: '700',
  },
  placeAction: {
    color: colors.brand.primary,
    fontWeight: '700',
  },
  filterToggle: {
    marginBottom: spacing.sm,
  },
  filterToggleText: {
    ...typography.body,
    color: colors.brand.primary,
    fontWeight: '600',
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
    ...typography.body,
    color: colors.brand.muted,
    marginTop: spacing.md,
  },
});
