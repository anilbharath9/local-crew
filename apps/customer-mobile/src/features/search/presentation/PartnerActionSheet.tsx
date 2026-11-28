import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useRequireAuth } from '../../auth/application/useRequireAuth';
import type { ProviderSearchResult } from '../../catalog/domain/types';
import { createCallbackRequest } from '../infrastructure/callback-api';
import { recordContactView } from '../infrastructure/contact-api';

const CONTACT_FIRST = new Set([
  'electrical',
  'plumbing',
  'cleaning',
  'car_drivers',
  'ambulance',
  'paint_artists',
  'photographers',
  'interior_designers',
]);

type Props = {
  partner: ProviderSearchResult | null;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  onClose: () => void;
};

function presentName(value: string) {
  return value.replace(/^\[DEMO\]\s*(?:—|-)?\s*/i, '').trim();
}

export function PartnerActionSheet({
  partner,
  categoryId,
  categorySlug,
  categoryName,
  onClose,
}: Props) {
  const { requireAuth, isAuthenticated } = useRequireAuth();
  const [busy, setBusy] = useState<'call' | 'callback' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = partner != null;
  const contactFirst = CONTACT_FIRST.has(categorySlug);
  const name = partner ? presentName(partner.partnerDisplayName) : '';

  async function onCall() {
    if (!partner) return;
    setError(null);
    setMessage(null);
    if (!isAuthenticated) {
      onClose();
      requireAuth({
        type: 'direct_call',
        listingId: partner.listingId,
        partnerId: partner.partnerId,
        partnerDisplayName: partner.partnerDisplayName,
        categorySlug,
      });
      return;
    }
    setBusy('call');
    try {
      const result = await recordContactView(partner.partnerId, partner.listingId);
      const tel = result.contactNumber.replace(/[^\d+]/g, '');
      setMessage('Call placed. This does not confirm the booking until someone updates it.');
      await Linking.openURL(`tel:${tel}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start the call.');
    } finally {
      setBusy(null);
    }
  }

  async function onCallback() {
    if (!partner) return;
    setError(null);
    setMessage(null);
    if (!isAuthenticated) {
      onClose();
      requireAuth({
        type: 'request_callback',
        listingId: partner.listingId,
        partnerId: partner.partnerId,
        partnerDisplayName: partner.partnerDisplayName,
        categorySlug,
      });
      return;
    }
    setBusy('callback');
    try {
      await createCallbackRequest({
        partnerId: partner.partnerId,
        listingId: partner.listingId,
      });
      setMessage('Callback requested. The partner still needs to confirm.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request a callback.');
    } finally {
      setBusy(null);
    }
  }

  function onBook() {
    if (!partner) return;
    onClose();
    requireAuth({
      type: 'make_booking',
      listingId: partner.listingId,
      partnerId: partner.partnerId,
      partnerDisplayName: partner.partnerDisplayName,
      categoryId,
      categorySlug,
      categoryName,
      pricingLabel: partner.pricingLabel,
    });
  }

  function onEnquiry() {
    if (!partner) return;
    onClose();
    requireAuth({
      type: 'create_lead',
      categoryId,
      categorySlug,
      categoryName,
      listingId: partner.listingId,
      partnerDisplayName: partner.partnerDisplayName,
    });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close partner actions">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.handle} />
          <Text style={styles.name}>{name}</Text>
          {partner?.title ? <Text style={styles.title}>{presentName(partner.title)}</Text> : null}
          {partner?.pricingLabel ? <Text style={styles.meta}>{partner.pricingLabel}</Text> : null}
          {partner?.distanceKm != null ? (
            <Text style={styles.meta}>{partner.distanceKm.toFixed(1)} km away</Text>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}

          {contactFirst ? (
            <Pressable
              style={styles.primary}
              onPress={() => void onCall()}
              disabled={busy != null}
              accessibilityRole="button"
              accessibilityLabel="Call partner"
            >
              {busy === 'call' ? (
                <ActivityIndicator color="#0B5A2F" />
              ) : (
                <Text style={styles.primaryText}>Call</Text>
              )}
            </Pressable>
          ) : null}

          {contactFirst ? (
            <Pressable
              style={styles.secondary}
              onPress={() => void onCallback()}
              disabled={busy != null}
              accessibilityRole="button"
              accessibilityLabel="Request callback"
            >
              {busy === 'callback' ? (
                <ActivityIndicator color="#0E6B38" />
              ) : (
                <Text style={styles.secondaryText}>Request callback</Text>
              )}
            </Pressable>
          ) : null}

          {contactFirst && categorySlug !== 'ambulance' ? (
            <Pressable
              style={styles.secondary}
              onPress={onBook}
              accessibilityRole="button"
              accessibilityLabel="Book this partner"
            >
              <Text style={styles.secondaryText}>Book</Text>
            </Pressable>
          ) : null}

          <Pressable
            style={styles.secondary}
            onPress={onEnquiry}
            accessibilityRole="button"
            accessibilityLabel="Send an enquiry"
          >
            <Text style={styles.secondaryText}>
              {categorySlug === 'hospital' ? 'Ask about this facility' : 'Send enquiry'}
            </Text>
          </Pressable>

          <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(20, 32, 27, 0.45)',
  },
  sheet: {
    backgroundColor: '#F7F8F7',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D5DDD8',
    marginBottom: 14,
  },
  name: {
    color: '#173028',
    fontSize: 20,
    fontWeight: '800',
  },
  title: {
    color: '#5C6B63',
    marginTop: 4,
    fontSize: 15,
  },
  meta: {
    color: '#0E6B38',
    marginTop: 4,
    fontWeight: '700',
  },
  error: {
    color: '#B42318',
    marginTop: 12,
  },
  message: {
    color: '#173028',
    marginTop: 12,
    lineHeight: 20,
  },
  primary: {
    marginTop: 16,
    backgroundColor: '#F0B429',
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#0B5A2F',
    fontSize: 16,
    fontWeight: '800',
  },
  secondary: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E6DDD0',
  },
  secondaryText: {
    color: '#0E6B38',
    fontSize: 16,
    fontWeight: '700',
  },
  close: {
    marginTop: 8,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#5C6B63',
    fontWeight: '700',
  },
});
