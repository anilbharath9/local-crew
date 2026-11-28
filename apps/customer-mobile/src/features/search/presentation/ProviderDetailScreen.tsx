import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';

import { useRequireAuth } from '../../auth/application/useRequireAuth';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { createCallbackRequest } from '../infrastructure/callback-api';
import { recordContactView } from '../infrastructure/contact-api';

type Props = NativeStackScreenProps<RootStackParamList, 'ProviderDetail'>;

const CONTACT_FIRST_SLUGS = new Set([
  'electrical',
  'plumbing',
  'cleaning',
  'car_drivers',
  'ambulance',
  'paint_artists',
  'photographers',
  'interior_designers',
]);

export function ProviderDetailScreen({ route }: Props) {
  const {
    listingId,
    partnerId,
    partnerDisplayName,
    title,
    categoryId,
    categorySlug,
    categoryName,
    pricingLabel,
    description,
    verificationBadges = [],
    availabilityStatus = 'unknown',
    lastUpdatedAt = null,
    isStale = false,
    offerType = null,
    emergencyNumbers = null,
    extraProfile = null,
    branches = null,
  } = route.params;
  const { requireAuth, isAuthenticated } = useRequireAuth();
  const [callError, setCallError] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [pendingContactCaseId, setPendingContactCaseId] = useState<string | null>(null);
  const [callbackBusy, setCallbackBusy] = useState(false);
  const [callbackMessage, setCallbackMessage] = useState<string | null>(null);

  const badges = verificationBadges.filter(
    (badge) => !/100%\s*safe|fully\s*safe/i.test(badge.label),
  );
  const isHospital = categorySlug === 'hospital';
  const contactFirst = CONTACT_FIRST_SLUGS.has(categorySlug);
  const showEmergencyBanner = categorySlug === 'ambulance';
  const hospitalGuidance =
    isHospital && typeof extraProfile?.emergencyQueryGuidance === 'string'
      ? String(extraProfile.emergencyQueryGuidance)
      : null;
  const hospitalSpecialties = isHospital && Array.isArray(extraProfile?.specialties)
    ? (extraProfile!.specialties as string[])
    : [];
  const hospitalServices = isHospital && Array.isArray(extraProfile?.facilityServices)
    ? (extraProfile!.facilityServices as string[])
    : [];
  const hospitalBeds =
    isHospital && typeof extraProfile?.totalBeds === 'number' ? Number(extraProfile.totalBeds) : null;
  const hospitalHours =
    isHospital && typeof extraProfile?.visitingHours === 'string'
      ? String(extraProfile.visitingHours)
      : null;
  const hospitalSupportPhone =
    isHospital && typeof extraProfile?.emergencySupportContactE164 === 'string'
      ? String(extraProfile.emergencySupportContactE164)
      : null;

  async function onDirectCall() {
    setCallError(null);
    setCalling(true);
    try {
      const result = await recordContactView(partnerId, listingId);
      setPendingContactCaseId(result.contactCase.leadId);
      const tel = result.contactNumber.replace(/[^\d+]/g, '');
      await Linking.openURL(`tel:${tel}`);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Unable to start call');
    } finally {
      setCalling(false);
    }
  }

  async function onHospitalSupportDial() {
    if (!hospitalSupportPhone) {
      setCallError('No hospital support number published');
      return;
    }
    setCallError(null);
    const tel = hospitalSupportPhone.replace(/[^\d+]/g, '');
    await Linking.openURL(`tel:${tel}`);
  }

  async function onRequestCallback() {
    setCallError(null);
    setCallbackMessage(null);
    setCallbackBusy(true);
    try {
      const result = await createCallbackRequest({ partnerId, listingId });
      setPendingContactCaseId(result.contactCase.leadId);
      setCallbackMessage('Callback requested. Pending confirmation case opened.');
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Unable to request callback');
    } finally {
      setCallbackBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      {showEmergencyBanner ? (
        <View style={styles.emergencyBanner} accessibilityRole="summary">
          <Text style={styles.emergencyTitle}>Emergency? Call government helplines</Text>
          <View style={styles.emergencyRow}>
            <Pressable
              style={styles.emergencyButton}
              onPress={() => Linking.openURL('tel:112')}
              accessibilityRole="button"
              accessibilityLabel="Call 112"
            >
              <Text style={styles.emergencyButtonText}>112</Text>
            </Pressable>
            <Pressable
              style={styles.emergencyButton}
              onPress={() => Linking.openURL(`tel:${emergencyNumbers?.regional ?? '108'}`)}
              accessibilityRole="button"
              accessibilityLabel="Call 108"
            >
              <Text style={styles.emergencyButtonText}>{emergencyNumbers?.regional ?? '108'}</Text>
            </Pressable>
          </View>
          <Text style={styles.emergencyHint}>
            Private ambulance numbers are for booking/availability inquiry only — not live dispatch
            confirmation.
          </Text>
        </View>
      ) : null}

      <Text style={styles.eyebrow}>{categoryName}</Text>
      <Text style={styles.title}>{partnerDisplayName}</Text>
      <Text style={styles.body}>{title}</Text>
      {pricingLabel ? <Text style={styles.meta}>{pricingLabel}</Text> : null}
      {offerType ? (
        <Text style={styles.meta}>
          {offerType === 'vehicle_included'
            ? 'Vehicle included'
            : offerType === 'photo_video_package'
              ? 'Photo + video package'
              : offerType === 'photographer_only'
                ? 'Photographer only'
                : offerType === 'design_and_execution'
                  ? 'Design + execution'
                  : offerType === 'consultation_only'
                    ? 'Consultation only'
                    : 'Driver only'}
        </Text>
      ) : null}
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {hospitalGuidance ? <Text style={styles.guidance}>{hospitalGuidance}</Text> : null}

      {isHospital ? (
        <View style={styles.infoBlock}>
          <Text style={styles.infoHeading}>Facility information</Text>
          {hospitalBeds != null ? (
            <Text style={styles.infoLine}>Static bed capacity: {hospitalBeds}</Text>
          ) : null}
          {hospitalHours ? <Text style={styles.infoLine}>Visiting hours: {hospitalHours}</Text> : null}
          {hospitalSpecialties.length > 0 ? (
            <Text style={styles.infoLine}>Specialties: {hospitalSpecialties.join(', ')}</Text>
          ) : null}
          {hospitalServices.length > 0 ? (
            <Text style={styles.infoLine}>
              Best / facility services: {hospitalServices.join(', ')}
            </Text>
          ) : null}
          {branches && branches.length > 0 ? (
            <View style={styles.branchList}>
              <Text style={styles.infoHeading}>Branches</Text>
              {branches.map((branch) => (
                <Text key={branch.id} style={styles.infoLine}>
                  {branch.name}
                  {branch.city ? ` · ${branch.city}` : ''}
                  {typeof branch.totalBeds === 'number' ? ` · ${branch.totalBeds} beds (static)` : ''}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.statusRow}>
        <Text style={styles.statusLabel}>Availability</Text>
        <Text style={[styles.statusValue, (isStale || availabilityStatus === 'stale') && styles.stale]}>
          {isStale || availabilityStatus === 'stale' ? 'Stale' : availabilityStatus}
        </Text>
      </View>
      <Text style={[styles.freshness, (isStale || availabilityStatus === 'stale') && styles.stale]}>
        {lastUpdatedAt
          ? `Last updated: ${new Date(lastUpdatedAt).toLocaleString()}`
          : 'Last updated: unknown'}
      </Text>

      {badges.length > 0 ? (
        <View style={styles.badges}>
          {badges.map((badge) => (
            <View key={badge.code} style={styles.badge}>
              <Text style={styles.badgeText}>{badge.label}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.noBadge}>No scoped verification badges on this listing</Text>
      )}

      <Text style={styles.hint}>
        {isHospital
          ? isAuthenticated
            ? 'Informational listing — enquire for appointments; dial support without creating a contact case.'
            : 'Browse hospital info freely. Appointment enquiry asks you to sign in.'
          : isAuthenticated
            ? 'You are signed in — Direct Call records a pending confirmation case (dial alone does not confirm a booking).'
            : 'Browsing as guest. Direct Call, callback, lead, or booking will ask you to sign in.'}
      </Text>
      {callError ? <Text style={styles.error}>{callError}</Text> : null}
      {pendingContactCaseId ? (
        <Text style={styles.hint}>
          Pending confirmation case opened. Dial alone does not confirm a booking.
        </Text>
      ) : null}
      {callbackMessage ? <Text style={styles.hint}>{callbackMessage}</Text> : null}

      {contactFirst ? (
        <Pressable
          style={styles.button}
          disabled={calling}
          onPress={() => {
            if (isAuthenticated) {
              void onDirectCall();
              return;
            }
            requireAuth({
              type: 'direct_call',
              listingId,
              partnerId,
              partnerDisplayName,
              categorySlug,
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Direct Call"
        >
          <Text style={styles.buttonText}>{calling ? 'Opening dialer…' : 'Direct Call'}</Text>
        </Pressable>
      ) : null}

      {isHospital ? (
        <Pressable
          style={styles.button}
          onPress={() =>
            requireAuth({
              type: 'create_lead',
              categoryId,
              categorySlug,
              categoryName,
              listingId,
              partnerDisplayName,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Appointment enquiry"
        >
          <Text style={styles.buttonText}>Appointment / info enquiry</Text>
        </Pressable>
      ) : null}

      {isHospital && hospitalSupportPhone ? (
        <Pressable
          style={styles.secondaryButton}
          onPress={() => {
            void onHospitalSupportDial();
          }}
          accessibilityRole="button"
          accessibilityLabel="Call hospital support"
        >
          <Text style={styles.secondaryButtonText}>Call facility support</Text>
        </Pressable>
      ) : null}

      {contactFirst ? (
        <Pressable
          style={styles.secondaryButton}
          onPress={() =>
            requireAuth({
              type: 'create_lead',
              categoryId,
              categorySlug,
              categoryName,
              listingId,
              partnerDisplayName,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Create lead"
        >
          <Text style={styles.secondaryButtonText}>Create enquiry / lead</Text>
        </Pressable>
      ) : null}

      {contactFirst ? (
        <Pressable
          style={styles.secondaryButton}
          disabled={callbackBusy}
          onPress={() => {
            if (isAuthenticated) {
              void onRequestCallback();
              return;
            }
            requireAuth({
              type: 'request_callback',
              listingId,
              partnerId,
              partnerDisplayName,
              categorySlug,
            });
          }}
          accessibilityRole="button"
          accessibilityLabel="Request callback"
        >
          <Text style={styles.secondaryButtonText}>
            {callbackBusy ? 'Requesting…' : 'Request callback'}
          </Text>
        </Pressable>
      ) : null}

      {contactFirst && categorySlug !== 'ambulance' ? (
        <Pressable
          style={styles.secondaryButton}
          onPress={() =>
            requireAuth({
              type: 'make_booking',
              listingId,
              partnerId,
              partnerDisplayName,
              categoryId,
              categorySlug,
              categoryName,
              pricingLabel,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Make booking"
        >
          <Text style={styles.secondaryButtonText}>Make booking</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    padding: spacing.lg,
  },
  emergencyBanner: {
    backgroundColor: '#1B1B1B',
    padding: spacing.md,
    borderRadius: 8,
    marginBottom: spacing.md,
  },
  emergencyTitle: {
    ...typography.body,
    color: '#FFFFFF',
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  emergencyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  emergencyButton: {
    flex: 1,
    backgroundColor: '#C62828',
    paddingVertical: spacing.sm,
    borderRadius: 6,
    alignItems: 'center',
  },
  emergencyButtonText: {
    ...typography.title,
    color: '#FFFFFF',
  },
  emergencyHint: {
    ...typography.caption,
    color: '#F0F0F0',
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
    marginBottom: spacing.xs,
  },
  body: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.sm,
  },
  meta: {
    ...typography.caption,
    color: colors.brand.primary,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  description: {
    ...typography.body,
    color: colors.brand.ink,
    marginBottom: spacing.md,
  },
  guidance: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  infoBlock: {
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: '#F5F7FA',
    borderRadius: 8,
  },
  infoHeading: {
    ...typography.body,
    color: colors.brand.ink,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  infoLine: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: 4,
  },
  branchList: {
    marginTop: spacing.sm,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  statusLabel: {
    ...typography.caption,
    color: colors.brand.muted,
  },
  statusValue: {
    ...typography.caption,
    color: colors.brand.ink,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  stale: {
    color: '#B45309',
  },
  freshness: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  badge: {
    backgroundColor: '#E8F0FE',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 4,
  },
  badgeText: {
    ...typography.caption,
    color: colors.brand.primary,
  },
  noBadge: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  hint: {
    ...typography.caption,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  error: {
    ...typography.caption,
    color: '#C62828',
    marginBottom: spacing.sm,
  },
  button: {
    backgroundColor: colors.brand.primary,
    paddingVertical: spacing.md,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  buttonText: {
    ...typography.body,
    color: colors.brand.surface,
    fontWeight: '700',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.brand.primary,
    paddingVertical: spacing.md,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  secondaryButtonText: {
    ...typography.body,
    color: colors.brand.primary,
    fontWeight: '700',
  },
});
