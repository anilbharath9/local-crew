import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import type { Locality } from '../domain/types';
import {
  AvailabilityApiError,
  fetchAvailability,
  updateAvailability,
} from '../infrastructure/availability-api';

export function LocalityScreen() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['partner-availability'], queryFn: fetchAvailability });
  const [type, setType] = useState<'radius' | 'pincode'>('radius');
  const [radiusKm, setRadiusKm] = useState('10');
  const [pincodes, setPincodes] = useState('');
  const [label, setLabel] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loc = query.data?.locality;
    if (!loc) return;
    setType(loc.type);
    if (loc.radiusKm) setRadiusKm(String(loc.radiusKm));
    if (loc.pincodes?.length) setPincodes(loc.pincodes.join(', '));
    if (loc.label) setLabel(loc.label);
    if (loc.origin) {
      setLat(String(loc.origin.lat));
      setLng(String(loc.origin.lng));
    }
  }, [query.data]);

  const save = useMutation({
    mutationFn: () => {
      const locality: Locality = {
        type,
        label: label.trim() || undefined,
      };
      if (type === 'radius') {
        const n = Number(radiusKm);
        if (!Number.isFinite(n) || n < 1) {
          throw new AvailabilityApiError(400, 'Enter a valid radius in km');
        }
        locality.radiusKm = n;
        if (lat && lng) {
          locality.origin = { lat: Number(lat), lng: Number(lng) };
        }
      } else {
        const list = pincodes
          .split(/[,\s]+/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (list.length === 0) {
          throw new AvailabilityApiError(400, 'Enter at least one pincode');
        }
        locality.pincodes = list;
      }
      return updateAvailability({ locality });
    },
    onSuccess: async (data) => {
      queryClient.setQueryData(['partner-availability'], data);
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof AvailabilityApiError ? err.message : 'Save failed');
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Locality & radius</Text>
      <Text style={styles.subtitle}>Define where you serve customers.</Text>

      <View style={styles.tabs}>
        {(['radius', 'pincode'] as const).map((t) => (
          <Pressable
            key={t}
            style={[styles.tab, type === t && styles.tabActive]}
            onPress={() => setType(t)}
          >
            <Text style={[styles.tabText, type === t && styles.tabTextActive]}>
              {t === 'radius' ? 'Radius' : 'Pincodes'}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        style={styles.input}
        value={label}
        onChangeText={setLabel}
        placeholder="Area label (optional)"
        placeholderTextColor={colors.brand.muted}
      />

      {type === 'radius' ? (
        <>
          <TextInput
            style={styles.input}
            value={radiusKm}
            onChangeText={setRadiusKm}
            keyboardType="number-pad"
            placeholder="Radius km"
            placeholderTextColor={colors.brand.muted}
          />
          <TextInput
            style={styles.input}
            value={lat}
            onChangeText={setLat}
            keyboardType="decimal-pad"
            placeholder="Origin lat (optional)"
            placeholderTextColor={colors.brand.muted}
          />
          <TextInput
            style={styles.input}
            value={lng}
            onChangeText={setLng}
            keyboardType="decimal-pad"
            placeholder="Origin lng (optional)"
            placeholderTextColor={colors.brand.muted}
          />
        </>
      ) : (
        <TextInput
          style={[styles.input, styles.multiline]}
          value={pincodes}
          onChangeText={setPincodes}
          placeholder="Pincodes (comma or space separated)"
          placeholderTextColor={colors.brand.muted}
          multiline
        />
      )}

      <Pressable
        style={[styles.button, save.isPending && styles.buttonDisabled]}
        disabled={save.isPending}
        onPress={() => save.mutate()}
      >
        <Text style={styles.buttonText}>{save.isPending ? 'Saving…' : 'Save locality'}</Text>
      </Pressable>
      {save.isPending ? <ActivityIndicator color={colors.brand.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {save.isSuccess ? <Text style={styles.ok}>Saved.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.brand.surface,
    flexGrow: 1,
  },
  title: { ...typography.title, color: colors.brand.ink },
  subtitle: { ...typography.caption, color: colors.brand.muted, marginBottom: spacing.sm },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D5DCD8',
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  tabActive: { borderColor: colors.brand.primary, backgroundColor: '#E7F0EC' },
  tabText: { ...typography.body, color: colors.brand.muted, fontWeight: '600' },
  tabTextActive: { color: colors.brand.primary },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D5DCD8',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.brand.ink,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  error: { ...typography.body, color: colors.brand.danger },
  ok: { ...typography.caption, color: colors.brand.primary },
});
