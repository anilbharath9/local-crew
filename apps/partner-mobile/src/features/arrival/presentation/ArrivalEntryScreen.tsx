import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { RootStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ArrivalEntry'>;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function ArrivalEntryScreen({ navigation }: Props) {
  const [bookingId, setBookingId] = useState('');
  const trimmed = bookingId.trim();
  const valid = UUID_RE.test(trimmed);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Arrival verification</Text>
      <Text style={styles.body}>
        Enter the booking ID, then choose Scan QR, 3-digit code, or manual identity confirm.
      </Text>
      <TextInput
        style={styles.input}
        value={bookingId}
        onChangeText={setBookingId}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Booking UUID"
        placeholderTextColor={colors.brand.muted}
      />
      <Pressable
        style={[styles.button, !valid && styles.buttonDisabled]}
        disabled={!valid}
        onPress={() => navigation.navigate('ArrivalVerify', { bookingId: trimmed })}
      >
        <Text style={styles.buttonText}>Continue</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    gap: spacing.md,
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: '#fff',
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
