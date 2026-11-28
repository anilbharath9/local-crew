import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { AuthStackParamList } from '../features/auth/presentation/auth-navigation.types';
import type { PendingAuthAction } from '../features/auth/domain/types';
import type { VerificationBadge } from '../features/catalog/domain/types';

export type MainTabParamList = {
  Home: undefined;
  Search: undefined;
  Bookings: undefined;
  Account: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  CategorySearch: {
    categoryId: string;
    categorySlug: string;
    categoryName: string;
  };
  ProviderDetail: {
    listingId: string;
    partnerId: string;
    partnerDisplayName: string;
    title: string;
    categoryId: string;
    categorySlug: string;
    categoryName: string;
    pricingLabel?: string | null;
    description?: string | null;
    verificationBadges?: VerificationBadge[];
    availabilityStatus?: string;
    lastUpdatedAt?: string | null;
    isStale?: boolean;
    offerType?:
      | 'driver_only'
      | 'vehicle_included'
      | 'photographer_only'
      | 'photo_video_package'
      | 'consultation_only'
      | 'design_and_execution'
      | null;
    emergencyNumbers?: { national: string; regional: string } | null;
    extraProfile?: Record<string, unknown> | null;
    branches?: Array<{
      id: string;
      name: string;
      addressLine1?: string | null;
      city?: string | null;
      state?: string | null;
      pincode?: string | null;
      contactE164?: string | null;
      totalBeds?: number | null;
    }> | null;
  };
  BookingCreate: {
    listingId: string;
    partnerId: string;
    partnerDisplayName: string;
    categoryId: string;
    categorySlug: string;
    categoryName: string;
    pricingLabel?: string | null;
  };
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  IntentResume: { action: PendingAuthAction };
  LeadCreate: {
    categoryId: string;
    categorySlug: string;
    categoryName: string;
    listingId?: string;
    partnerDisplayName?: string;
  };
  BookingTimeline: { bookingId: string };
  Chat: {
    leadId?: string;
    bookingId?: string;
    partnerId?: string;
    title?: string;
  };
  SupportChat: undefined;
};

export type RootStackScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  RootStackScreenProps<keyof RootStackParamList>
>;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
