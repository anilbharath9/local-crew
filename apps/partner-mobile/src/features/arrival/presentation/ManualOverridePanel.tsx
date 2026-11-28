import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  disabled?: boolean;
  onConfirm: (overrideReason: string) => void;
};

export function ManualOverridePanel({ disabled, onConfirm }: Props) {
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const trimmed = reason.trim();
  const canSubmit = confirmed && trimmed.length >= 3 && !disabled;

  return (
    <View style={styles.box}>
      <Text style={styles.label}>Manual identity confirm</Text>
      <Text style={styles.help}>
        Use when QR or the 3-digit code is unavailable. Confirm the person on site matches this
        booking, then record why.
      </Text>

      <Pressable
        style={styles.checkRow}
        onPress={() => setConfirmed((v) => !v)}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: confirmed }}
      >
        <View style={[styles.checkbox, confirmed && styles.checkboxOn]}>
          {confirmed ? <Text style={styles.checkMark}>✓</Text> : null}
        </View>
        <Text style={styles.checkLabel}>I confirmed the customer / recipient identity</Text>
      </Pressable>

      <TextInput
        style={styles.input}
        value={reason}
        onChangeText={setReason}
        placeholder="Reason (e.g. verified photo ID / relative on site)"
        placeholderTextColor={colors.brand.muted}
        editable={!disabled}
        multiline
      />

      <Pressable
        style={[styles.button, !canSubmit && styles.buttonDisabled]}
        disabled={!canSubmit}
        onPress={() => onConfirm(trimmed)}
      >
        <Text style={styles.buttonText}>Confirm arrival</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: spacing.md,
  },
  label: {
    ...typography.title,
    fontSize: 18,
    color: colors.brand.ink,
  },
  help: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: {
    backgroundColor: colors.brand.primary,
  },
  checkMark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  checkLabel: {
    ...typography.body,
    color: colors.brand.ink,
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 72,
    textAlignVertical: 'top',
    color: colors.brand.ink,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
