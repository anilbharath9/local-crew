import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { useDutyToggle } from '../application/useDutyToggle';

export function DutyToggle() {
  const { isOnDuty, loading, error, toggleDuty } = useDutyToggle();

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Duty status</Text>
      <Text style={styles.status}>{isOnDuty ? 'On Duty' : 'Off Duty'}</Text>
      <Text style={styles.hint}>
        {isOnDuty
          ? 'You can receive new leads. A persistent notification stays visible.'
          : 'Turn On Duty to receive leads. Live GPS sharing is disabled for now.'}
      </Text>

      <Pressable
        style={[styles.button, isOnDuty ? styles.buttonOff : styles.buttonOn, loading && styles.disabled]}
        onPress={toggleDuty}
        disabled={loading}
        accessibilityRole="switch"
        accessibilityState={{ checked: isOnDuty, busy: loading }}
        accessibilityLabel={isOnDuty ? 'Go Off Duty' : 'Go On Duty'}
      >
        {loading ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.buttonText}>{isOnDuty ? 'Go Off Duty' : 'Go On Duty'}</Text>
        )}
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.xs,
  },
  status: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  hint: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  button: {
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonOn: {
    backgroundColor: colors.brand.primary,
  },
  buttonOff: {
    backgroundColor: colors.brand.danger,
  },
  disabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: colors.brand.surface,
    fontSize: 16,
    fontWeight: '600',
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginTop: spacing.sm,
  },
});
