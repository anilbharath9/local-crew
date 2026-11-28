import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  disabled?: boolean;
  onSubmitCode: (arrivalCode: string) => void;
};

export function CodeEntryPanel({ disabled, onSubmitCode }: Props) {
  const [code, setCode] = useState('');

  const normalized = code.replace(/\D/g, '').slice(0, 3);
  const canSubmit = normalized.length === 3 && !disabled;

  return (
    <View style={styles.box}>
      <Text style={styles.label}>Enter the 3-digit arrival code</Text>
      <Text style={styles.help}>
        Customer (or the person on site) can share this code when the booking was made for someone
        else.
      </Text>
      <TextInput
        style={styles.input}
        value={normalized}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="000"
        placeholderTextColor={colors.brand.muted}
        editable={!disabled}
        accessibilityLabel="Three digit arrival code"
      />
      <Pressable
        style={[styles.button, !canSubmit && styles.buttonDisabled]}
        disabled={!canSubmit}
        onPress={() => onSubmitCode(normalized)}
      >
        <Text style={styles.buttonText}>Verify code</Text>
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
  input: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 28,
    letterSpacing: 8,
    textAlign: 'center',
    color: colors.brand.ink,
    fontWeight: '700',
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
