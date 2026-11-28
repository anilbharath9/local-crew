import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ProviderSearchResult } from '../../catalog/domain/types';
import { colors, radius, shadow, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  item: ProviderSearchResult;
  onPress: () => void;
};

function formatLastUpdated(iso: string | null): string {
  if (!iso) return 'Last updated: unknown';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Last updated: unknown';
  return `Last updated: ${date.toLocaleString()}`;
}

function presentLabel(value: string) {
  return value.replace(/^\[DEMO\]\s*(?:—|-)?\s*/i, '').trim();
}

export function ProviderResultCard({ item, onPress }: Props) {
  const badges = (item.verificationBadges ?? []).filter(
    (badge) => !/100%\s*safe|fully\s*safe/i.test(badge.label),
  );

  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.partnerDisplayName}`}
    >
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.partnerDisplayName.trim().charAt(0).toUpperCase() || 'P'}
          </Text>
        </View>
        <Text style={styles.rowTitle}>{presentLabel(item.partnerDisplayName)}</Text>
        {item.isStale || item.availabilityStatus === 'stale' ? (
          <Text style={styles.stale}>Stale</Text>
        ) : (
          <Text style={styles.availability}>{item.availabilityStatus || 'unknown'}</Text>
        )}
      </View>

      <Text style={styles.rowBody}>{presentLabel(item.title)}</Text>
      {item.subcategory ? <Text style={styles.meta}>Subcategory: {item.subcategory}</Text> : null}
      {item.offerType ? (
        <Text style={styles.meta}>
          {item.offerType === 'vehicle_included'
            ? 'Vehicle included'
            : item.offerType === 'photo_video_package'
              ? 'Photo + video package'
              : item.offerType === 'photographer_only'
                ? 'Photographer only'
                : item.offerType === 'design_and_execution'
                  ? 'Design + execution'
                  : item.offerType === 'consultation_only'
                    ? 'Consultation only'
                    : 'Driver only'}
        </Text>
      ) : null}
      {item.pricingLabel ? <Text style={styles.meta}>{item.pricingLabel}</Text> : null}
      {item.emergencyNumbers ? (
        <Text style={styles.meta}>
          Emergency: {item.emergencyNumbers.national} / {item.emergencyNumbers.regional}
        </Text>
      ) : null}
      {item.distanceKm != null ? (
        <Text style={styles.meta}>{item.distanceKm.toFixed(1)} km away</Text>
      ) : null}
      {item.ratingAverage != null ? (
        <Text style={styles.meta}>Rating {item.ratingAverage.toFixed(1)}</Text>
      ) : null}

      {badges.length > 0 ? (
        <View style={styles.badges}>
          {badges.map((badge) => (
            <View key={badge.code} style={styles.badge}>
              <Text style={styles.badgeText}>{badge.label}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.noBadge}>No scoped verification badges yet</Text>
      )}

      <Text style={[styles.freshness, (item.isStale || item.availabilityStatus === 'stale') && styles.freshnessStale]}>
        {formatLastUpdated(item.lastUpdatedAt)}
        {item.isStale || item.availabilityStatus === 'stale' ? ' · availability may be outdated' : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.brand.white,
    ...shadow.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand.forestSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.brand.primary,
    fontWeight: '800',
    fontSize: 16,
  },
  rowTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    flex: 1,
  },
  availability: {
    ...typography.caption,
    color: colors.brand.primary,
    textTransform: 'capitalize',
    fontWeight: '600',
  },
  stale: {
    ...typography.caption,
    color: colors.brand.danger,
    fontWeight: '700',
  },
  rowBody: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.xs,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.primary,
    marginTop: spacing.xs,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  badge: {
    backgroundColor: '#E7F0EC',
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '600',
  },
  noBadge: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.sm,
  },
  freshness: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.sm,
  },
  freshnessStale: {
    color: colors.brand.danger,
  },
});
