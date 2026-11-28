import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { useSlaCountdown } from '../application/useSlaCountdown';
import type { PartnerLeadFeedItem } from '../domain/types';

type Props = {
  item: PartnerLeadFeedItem;
  onPress: () => void;
};

export function LeadFeedItemCard({ item, onPress }: Props) {
  const sla = useSlaCountdown(item.expiresAt);

  return (
    <Pressable style={styles.card} onPress={onPress} accessibilityRole="button">
      <View style={styles.row}>
        <Text style={styles.category}>{item.categoryName ?? 'Service request'}</Text>
        <Text style={[styles.sla, sla.expired && styles.slaExpired]}>{sla.label}</Text>
      </View>
      <Text style={styles.summary} numberOfLines={2}>
        {item.requirementSummary}
      </Text>
      <Text style={styles.meta}>
        {item.customer.displayName} · {item.customer.phoneMasked ?? 'Phone hidden'} · {item.status}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#D9E0DB',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  category: {
    ...typography.body,
    fontWeight: '700',
    color: colors.brand.ink,
    flex: 1,
  },
  sla: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '600',
  },
  slaExpired: {
    color: colors.brand.danger,
  },
  summary: {
    ...typography.body,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
  },
});
