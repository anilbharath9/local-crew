import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '../../../shared/ui/BrandMark';
import { colors, radius, spacing } from '../../../shared/theme/tokens';

type Props = {
  title: string;
  subtitle: string;
  children: ReactNode;
  onBack?: () => void;
};

export function AuthFrame({ title, subtitle, children, onBack }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.hero}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.back}
          >
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        <BrandMark size={72} />
        <Text style={styles.kicker}>LOCALCREW</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.sheet}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand.primary,
  },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  back: {
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
    paddingVertical: spacing.xs,
  },
  backSpacer: {
    height: 28,
  },
  backText: {
    color: colors.brand.goldSoft,
    fontWeight: '700',
  },
  kicker: {
    marginTop: spacing.md,
    color: colors.brand.accent,
    letterSpacing: 2,
    fontSize: 12,
    fontWeight: '800',
  },
  title: {
    marginTop: spacing.xs,
    color: colors.brand.white,
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    marginTop: spacing.sm,
    color: '#D7E4DC',
    fontSize: 15,
    lineHeight: 22,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
});
