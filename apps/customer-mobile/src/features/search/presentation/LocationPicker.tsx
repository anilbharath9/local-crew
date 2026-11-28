import * as Location from 'expo-location';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { SearchLocation } from '../../catalog/domain/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';

type Props = {
  value: SearchLocation;
  onChange: (location: SearchLocation) => void;
};

export function LocationPicker({ value, onChange }: Props) {
  const [city, setCity] = useState(value.city ?? 'Sircilla');
  const [area, setArea] = useState(value.area ?? '');
  const [pincode, setPincode] = useState(value.pincode ?? '');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function useGps() {
    setError(null);
    setGpsLoading(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError('Location permission is required for GPS search.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      onChange({
        mode: 'gps',
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        label: 'Current location (GPS)',
      });
    } catch {
      setError('Unable to read GPS. Try city, area, or pincode instead.');
    } finally {
      setGpsLoading(false);
    }
  }

  function applyCity() {
    const trimmed = city.trim();
    if (!trimmed) {
      setError('Enter a city name.');
      return;
    }
    setError(null);
    onChange({ mode: 'city', city: trimmed, label: trimmed });
  }

  function applyArea() {
    const cityTrim = city.trim() || 'Sircilla';
    const areaTrim = area.trim();
    if (!areaTrim) {
      setError('Enter an area or neighborhood.');
      return;
    }
    setError(null);
    onChange({
      mode: 'area',
      city: cityTrim,
      area: areaTrim,
      label: `${areaTrim}, ${cityTrim}`,
    });
  }

  function applyPincode() {
    const pin = pincode.trim();
    if (!/^\d{6}$/.test(pin)) {
      setError('Enter a valid 6-digit pincode.');
      return;
    }
    setError(null);
    onChange({ mode: 'pincode', pincode: pin, label: `PIN ${pin}` });
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Location</Text>
      <Text style={styles.current}>Using: {value.label}</Text>

      <Pressable
        style={styles.gpsButton}
        onPress={useGps}
        disabled={gpsLoading}
        accessibilityRole="button"
        accessibilityLabel="Use current GPS location"
      >
        {gpsLoading ? (
          <ActivityIndicator color={colors.brand.surface} />
        ) : (
          <Text style={styles.gpsButtonText}>Use GPS</Text>
        )}
      </Pressable>

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={city}
          onChangeText={setCity}
          placeholder="City"
          placeholderTextColor={colors.brand.muted}
          accessibilityLabel="City"
        />
        <Pressable style={styles.smallButton} onPress={applyCity}>
          <Text style={styles.smallButtonText}>City</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={area}
          onChangeText={setArea}
          placeholder="Area / neighborhood"
          placeholderTextColor={colors.brand.muted}
          accessibilityLabel="Area"
        />
        <Pressable style={styles.smallButton} onPress={applyArea}>
          <Text style={styles.smallButtonText}>Area</Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={pincode}
          onChangeText={setPincode}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="Pincode"
          placeholderTextColor={colors.brand.muted}
          accessibilityLabel="Pincode"
        />
        <Pressable style={styles.smallButton} onPress={applyPincode}>
          <Text style={styles.smallButtonText}>PIN</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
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
    marginBottom: spacing.xs,
    fontWeight: '600',
  },
  current: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.sm,
  },
  gpsButton: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.sm + 2,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  gpsButtonText: {
    color: colors.brand.surface,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.brand.ink,
    backgroundColor: '#fff',
  },
  smallButton: {
    borderWidth: 1,
    borderColor: colors.brand.primary,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  smallButtonText: {
    color: colors.brand.primary,
    fontWeight: '600',
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
  },
});
