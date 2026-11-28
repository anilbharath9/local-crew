import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, spacing, typography } from '../theme/tokens';

type Props = TextInputProps & {
  label: string;
  prefix?: string;
};

export function AppTextField({ label, prefix, style, ...inputProps }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.field}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.brand.muted}
          style={[styles.input, style]}
          {...inputProps}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.caption,
    color: colors.brand.ink,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.brand.line,
    paddingHorizontal: spacing.md,
  },
  prefix: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.brand.primary,
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.brand.ink,
  },
});
