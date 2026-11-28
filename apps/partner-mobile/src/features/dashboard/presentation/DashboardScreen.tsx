import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useDutyBootstrap } from '../../duty/application/useDutyBootstrap';
import { DutyToggle } from '../../duty/presentation/DutyToggle';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { RootStackParamList } from '../../../navigation/types';

export function DashboardScreen() {
  useDutyBootstrap();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Dashboard</Text>
      <Text style={styles.body}>Manage duty status, then review leads and today&apos;s jobs.</Text>
      <DutyToggle />
      <Pressable style={styles.arrivalButton} onPress={() => navigation.navigate('ArrivalEntry')}>
        <Text style={styles.arrivalButtonText}>Verify arrival</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
  },
  arrivalButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  arrivalButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
