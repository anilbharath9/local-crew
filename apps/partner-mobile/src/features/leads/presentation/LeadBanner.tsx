import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  visible: boolean;
  title: string;
  body: string;
  onPress: () => void;
  onDismiss: () => void;
};

export function LeadBanner({ visible, title, body, onPress, onDismiss }: Props) {
  if (!visible) return null;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Pressable style={styles.content} onPress={onPress} accessibilityRole="button">
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </Pressable>
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss">
        <Text style={styles.dismiss}>Dismiss</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    zIndex: 20,
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  content: {
    flex: 1,
  },
  title: {
    color: colors.brand.surface,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 2,
  },
  body: {
    ...typography.caption,
    color: colors.brand.surface,
  },
  dismiss: {
    color: colors.brand.accent,
    fontWeight: '600',
    padding: spacing.xs,
  },
});
