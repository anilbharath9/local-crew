import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RootStackParamList } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { createCallbackRequest } from '../../search/infrastructure/callback-api';
import type { PendingAuthAction } from '../domain/types';

type Props = NativeStackScreenProps<RootStackParamList, 'IntentResume'>;

function titleFor(action: PendingAuthAction): string {
  switch (action.type) {
    case 'create_lead':
      return 'Continue lead';
    case 'request_callback':
      return 'Request callback';
    case 'make_booking':
      return 'Continue booking';
    case 'direct_call':
      return 'Direct Call';
  }
}

function bodyFor(action: PendingAuthAction): string {
  switch (action.type) {
    case 'create_lead':
      return `You are signed in. Continue the questionnaire for ${action.categoryName}${
        action.partnerDisplayName ? ` with ${action.partnerDisplayName}` : ''
      }.`;
    case 'request_callback':
      return `You are signed in. Resume callback request for ${action.partnerDisplayName}.`;
    case 'make_booking':
      return `You are signed in. Resume booking with ${action.partnerDisplayName}.`;
    case 'direct_call':
      return `You are signed in. Resume Direct Call for ${action.partnerDisplayName}.`;
  }
}

export function IntentResumeScreen({ route, navigation }: Props) {
  const { action } = route.params;
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const [callbackBusy, setCallbackBusy] = useState(false);
  const [callbackDone, setCallbackDone] = useState(false);

  async function submitCallback() {
    if (action.type !== 'request_callback') return;
    setCallbackError(null);
    setCallbackBusy(true);
    try {
      await createCallbackRequest({
        partnerId: action.partnerId,
        listingId: action.listingId,
      });
      setCallbackDone(true);
    } catch (err) {
      setCallbackError(err instanceof Error ? err.message : 'Callback request failed');
    } finally {
      setCallbackBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>Authenticated</Text>
      <Text style={styles.title}>{titleFor(action)}</Text>
      <Text style={styles.body}>{bodyFor(action)}</Text>
      {callbackError ? <Text style={styles.error}>{callbackError}</Text> : null}
      {callbackDone ? (
        <Text style={styles.body}>
          Callback requested. A pending confirmation case was opened — dial alone does not confirm
          a booking.
        </Text>
      ) : null}

      {action.type === 'create_lead' ? (
        <Pressable
          style={styles.button}
          onPress={() =>
            navigation.replace('LeadCreate', {
              categoryId: action.categoryId,
              categorySlug: action.categorySlug,
              categoryName: action.categoryName,
              listingId: action.listingId,
              partnerDisplayName: action.partnerDisplayName,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Continue lead questionnaire"
        >
          <Text style={styles.buttonText}>Continue questionnaire</Text>
        </Pressable>
      ) : action.type === 'make_booking' ? (
        <Pressable
          style={styles.button}
          onPress={() =>
            navigation.replace('BookingCreate', {
              listingId: action.listingId,
              partnerId: action.partnerId,
              partnerDisplayName: action.partnerDisplayName,
              categoryId: action.categoryId,
              categorySlug: action.categorySlug,
              categoryName: action.categoryName,
              pricingLabel: action.pricingLabel,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Continue booking"
        >
          <Text style={styles.buttonText}>Continue booking</Text>
        </Pressable>
      ) : action.type === 'request_callback' ? (
        <Pressable
          style={styles.button}
          disabled={callbackBusy || callbackDone}
          onPress={() => {
            void submitCallback();
          }}
          accessibilityRole="button"
          accessibilityLabel="Submit callback request"
        >
          <Text style={styles.buttonText}>
            {callbackDone ? 'Callback requested' : callbackBusy ? 'Submitting…' : 'Request callback'}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          style={styles.button}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Bookings' })}
          accessibilityRole="button"
          accessibilityLabel="Go to bookings"
        >
          <Text style={styles.buttonText}>Go to Bookings</Text>
        </Pressable>
      )}

      <Pressable
        style={styles.linkButton}
        onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
        accessibilityRole="button"
        accessibilityLabel="Back to home"
      >
        <Text style={styles.linkText}>Back to Home</Text>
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
  eyebrow: {
    ...typography.caption,
    color: colors.brand.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.xs,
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
  error: {
    ...typography.body,
    color: '#B00020',
    marginBottom: spacing.md,
  },
  button: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.brand.surface,
    fontSize: 16,
    fontWeight: '600',
  },
  linkButton: {
    marginTop: spacing.md,
    alignItems: 'center',
    padding: spacing.sm,
  },
  linkText: {
    ...typography.body,
    color: colors.brand.primary,
  },
});
