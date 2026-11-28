import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback } from 'react';

import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import type { PendingAuthAction } from '../domain/types';
import { setPendingAction } from './authSlice';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

function resumeAction(navigation: RootNav, action: PendingAuthAction) {
  if (action.type === 'create_lead') {
    navigation.navigate('LeadCreate', {
      categoryId: action.categoryId,
      categorySlug: action.categorySlug,
      categoryName: action.categoryName,
      listingId: action.listingId,
      partnerDisplayName: action.partnerDisplayName,
    });
    return;
  }

  if (action.type === 'make_booking') {
    navigation.navigate('BookingCreate', {
      listingId: action.listingId,
      partnerId: action.partnerId,
      partnerDisplayName: action.partnerDisplayName,
      categoryId: action.categoryId,
      categorySlug: action.categorySlug,
      categoryName: action.categoryName,
      pricingLabel: action.pricingLabel,
    });
    return;
  }

  if (action.type === 'direct_call') {
    navigation.navigate('ProviderDetail', {
      listingId: action.listingId,
      partnerId: action.partnerId,
      partnerDisplayName: action.partnerDisplayName,
      title: action.partnerDisplayName,
      categoryId: '',
      categorySlug: action.categorySlug ?? '',
      categoryName: action.categorySlug ?? 'Service',
    });
    return;
  }

  navigation.navigate('IntentResume', { action });
}

/**
 * Progressive auth gate (Req 3.2):
 * - Authenticated → resume original intent immediately
 * - Anonymous → stash intent, open OTP modal; after verify, intent resumes
 */
export function useRequireAuth() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.auth.status);
  const navigation = useNavigation<RootNav>();

  const requireAuth = useCallback(
    (action: PendingAuthAction, onAuthorized?: () => void) => {
      if (status === 'authenticated') {
        onAuthorized?.();
        resumeAction(navigation, action);
        return;
      }

      dispatch(setPendingAction(action));
      navigation.navigate('Auth', { screen: 'RequestOtp' });
    },
    [dispatch, navigation, status],
  );

  return { requireAuth, isAuthenticated: status === 'authenticated' };
}
