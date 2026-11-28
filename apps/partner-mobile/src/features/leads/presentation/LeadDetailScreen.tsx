import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { useSlaCountdown } from '../application/useSlaCountdown';
import { fetchPartnerLead, respondToLead } from '../infrastructure/leads-api';
import type { LeadsStackParamList } from './leads-navigation.types';

type Props = NativeStackScreenProps<LeadsStackParamList, 'LeadDetail'>;

export function LeadDetailScreen({ route, navigation }: Props) {
  const { leadId } = route.params;
  const queryClient = useQueryClient();
  const [declineReason, setDeclineReason] = useState('');
  const [quoteRupees, setQuoteRupees] = useState('');
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['partner-lead', leadId],
    queryFn: () => fetchPartnerLead(leadId),
  });

  const sla = useSlaCountdown(detailQuery.data?.expiresAt);

  async function submit(body: Parameters<typeof respondToLead>[1]) {
    setActionError(null);
    setBusy(true);
    try {
      const result = await respondToLead(leadId, body);
      await queryClient.invalidateQueries({ queryKey: ['partner-leads'] });
      await queryClient.invalidateQueries({ queryKey: ['partner-lead', leadId] });
      if (result.queued) {
        setActionError(result.message);
        return;
      }
      navigation.goBack();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (detailQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brand.primary} />
      </View>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>
          {detailQuery.error instanceof Error ? detailQuery.error.message : 'Lead not found'}
        </Text>
      </View>
    );
  }

  const lead = detailQuery.data;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{lead.categoryName ?? 'Lead detail'}</Text>
      <Text style={[styles.sla, sla.expired && styles.slaExpired]}>{sla.label}</Text>
      <Text style={styles.meta}>
        {lead.customer.displayName} · {lead.customer.phoneMasked ?? 'Phone hidden'} · {lead.status}
      </Text>
      <Pressable
        style={styles.chatButton}
        onPress={() =>
          navigation.navigate('Chat', {
            leadId,
            title: lead.categoryName ?? 'Lead chat',
          })
        }
      >
        <Text style={styles.chatButtonText}>Chat with customer</Text>
      </Pressable>
      <Text style={styles.section}>Requirement</Text>
      <Text style={styles.body}>{lead.requirementSummary}</Text>

      <Text style={styles.section}>Decline reason</Text>
      <TextInput
        style={styles.input}
        value={declineReason}
        onChangeText={setDeclineReason}
        placeholder="Required when declining"
        placeholderTextColor={colors.brand.muted}
        editable={!busy}
      />

      <Text style={styles.section}>Quote (INR)</Text>
      <TextInput
        style={styles.input}
        value={quoteRupees}
        onChangeText={setQuoteRupees}
        keyboardType="decimal-pad"
        placeholder="e.g. 1499"
        placeholderTextColor={colors.brand.muted}
        editable={!busy}
      />

      <Text style={styles.section}>Alternate slot (ISO datetime)</Text>
      <TextInput
        style={styles.input}
        value={slotStart}
        onChangeText={setSlotStart}
        placeholder="Start e.g. 2026-11-27T10:00:00.000Z"
        placeholderTextColor={colors.brand.muted}
        editable={!busy}
      />
      <TextInput
        style={styles.input}
        value={slotEnd}
        onChangeText={setSlotEnd}
        placeholder="End e.g. 2026-11-27T12:00:00.000Z"
        placeholderTextColor={colors.brand.muted}
        editable={!busy}
      />

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

      <Pressable
        style={[styles.button, styles.accept, busy && styles.disabled]}
        disabled={busy}
        onPress={() => void submit({ responseType: 'accept' })}
      >
        <Text style={styles.buttonText}>Accept</Text>
      </Pressable>

      <Pressable
        style={[styles.button, styles.decline, busy && styles.disabled]}
        disabled={busy}
        onPress={() =>
          void submit({ responseType: 'decline', reason: declineReason.trim() || undefined })
        }
      >
        <Text style={styles.buttonText}>Decline</Text>
      </Pressable>

      <Pressable
        style={[styles.button, styles.quote, busy && styles.disabled]}
        disabled={busy}
        onPress={() => {
          const rupees = Number(quoteRupees);
          if (!Number.isFinite(rupees) || rupees <= 0) {
            setActionError('Enter a valid quote amount in INR');
            return;
          }
          void submit({
            responseType: 'quote',
            amountPaise: Math.round(rupees * 100),
            currency: 'INR',
          });
        }}
      >
        <Text style={styles.buttonText}>Send quote</Text>
      </Pressable>

      <Pressable
        style={[styles.button, styles.slot, busy && styles.disabled]}
        disabled={busy}
        onPress={() =>
          void submit({
            responseType: 'alternate_slot',
            suggestedSlotStart: slotStart.trim(),
            suggestedSlotEnd: slotEnd.trim(),
            reason: 'Suggested alternate availability',
          })
        }
      >
        <Text style={styles.buttonText}>Suggest alternate slot</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
  },
  sla: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  slaExpired: {
    color: colors.brand.danger,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.muted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  chatButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  chatButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  section: {
    ...typography.caption,
    color: colors.brand.ink,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  body: {
    ...typography.body,
    color: colors.brand.ink,
  },
  input: {
    borderWidth: 1,
    borderColor: '#C9D1CC',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: '#fff',
    color: colors.brand.ink,
    marginBottom: spacing.sm,
  },
  button: {
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  accept: { backgroundColor: colors.brand.primary },
  decline: { backgroundColor: colors.brand.danger },
  quote: { backgroundColor: '#1F4E79' },
  slot: { backgroundColor: '#5C4B2A' },
  disabled: { opacity: 0.7 },
  buttonText: {
    color: colors.brand.surface,
    fontWeight: '600',
    fontSize: 16,
  },
  error: {
    ...typography.caption,
    color: colors.brand.danger,
    marginTop: spacing.sm,
  },
});
