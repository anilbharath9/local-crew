import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CatalogApiError,
  fetchCategories,
  searchProviders,
} from '../../catalog/infrastructure/catalog-api';
import type { SearchFilters, SearchLocation } from '../../catalog/domain/types';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, spacing, typography } from '../../../shared/theme/tokens';
import { BrandMark } from '../../../shared/ui/BrandMark';
import { DEFAULT_FILTERS, DEFAULT_LOCATION } from '../application/search-defaults';
import { LocationPicker } from './LocationPicker';
import { ProviderResultCard } from './ProviderResultCard';
import { SearchFiltersPanel } from './SearchFiltersPanel';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function SearchScreen() {
  const navigation = useNavigation<RootNav>();
  const insets = useSafeAreaInsets();
  const [location, setLocation] = useState<SearchLocation>(DEFAULT_LOCATION);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [categorySlug, setCategorySlug] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: fetchCategories,
  });

  const activeSlug = categorySlug ?? categoriesQuery.data?.[0]?.slug ?? null;

  const searchQuery = useQuery({
    queryKey: ['search', 'providers', activeSlug, location, filters],
    queryFn: () =>
      searchProviders({
        category: activeSlug!,
        location,
        subcategory: filters.subcategory.trim() || undefined,
        radiusKm: filters.radiusKm,
        priceBand: filters.priceBand,
        minRating: filters.minRating,
        verifiedOnly: filters.verifiedOnly,
        language: filters.language,
        limit: 20,
      }),
    enabled: Boolean(activeSlug),
  });

  const selectedCategory = useMemo(
    () => categoriesQuery.data?.find((c) => c.slug === activeSlug) ?? null,
    [activeSlug, categoriesQuery.data],
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={searchQuery.data?.results ?? []}
        keyExtractor={(item) => item.listingId}
        contentContainerStyle={[styles.list, { paddingTop: insets.top + spacing.md }]}
        ListHeaderComponent={
          <View>
            <BrandMark size={40} showWordmark />
            <Text style={styles.title}>Find a professional</Text>
            <Text style={styles.subtitle}>
              Filter by area, price, language, and verified partners.
            </Text>

            <LocationPicker value={location} onChange={setLocation} />

            <Text style={styles.label}>Category</Text>
            <View style={styles.chips}>
              {(categoriesQuery.data ?? []).map((category) => {
                const selected = category.slug === activeSlug;
                return (
                  <Pressable
                    key={category.id}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => setCategorySlug(category.slug)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {category.displayName.replace(/^\[DEMO\]\s*/i, '')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={styles.filterToggle}
              onPress={() => setShowFilters((prev) => !prev)}
              accessibilityRole="button"
            >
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
          !searchQuery.isLoading && activeSlug ? (
            <Text style={styles.empty}>No providers found for this search.</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <ProviderResultCard
            item={item}
            onPress={() =>
              navigation.navigate('ProviderDetail', {
                listingId: item.listingId,
                partnerId: item.partnerId,
                partnerDisplayName: item.partnerDisplayName,
                title: item.title,
                categoryId: item.categoryId,
                categorySlug: item.categorySlug,
                categoryName: selectedCategory?.displayName ?? item.categorySlug,
                pricingLabel: item.pricingLabel,
                description: item.description,
                verificationBadges: item.verificationBadges,
                availabilityStatus: item.availabilityStatus,
                lastUpdatedAt: item.lastUpdatedAt,
                isStale: item.isStale,
                offerType: item.offerType ?? null,
                emergencyNumbers: item.emergencyNumbers ?? null,
                extraProfile: item.extraProfile ?? null,
                branches: item.branches ?? null,
              })
            }
          />
        )}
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
  label: {
    ...typography.caption,
    color: colors.brand.ink,
    marginBottom: spacing.xs,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.brand.line,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.brand.white,
  },
  chipSelected: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.brand.forestSoft,
  },
  chipText: {
    ...typography.caption,
    color: colors.brand.ink,
  },
  chipTextSelected: {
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
