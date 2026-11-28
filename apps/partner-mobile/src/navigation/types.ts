import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { AuthStackParamList } from '../features/auth/presentation/auth-navigation.types';
import type { AvailabilityStackParamList } from '../features/availability/presentation/availability-navigation.types';
import type { JobsStackParamList } from '../features/jobs/presentation/jobs-navigation.types';
import type { LeadsStackParamList } from '../features/leads/presentation/leads-navigation.types';

export type MainTabParamList = {
  Dashboard: undefined;
  Leads: NavigatorScreenParams<LeadsStackParamList> | undefined;
  Jobs: NavigatorScreenParams<JobsStackParamList> | undefined;
  Availability: NavigatorScreenParams<AvailabilityStackParamList> | undefined;
  Earnings: undefined;
  Account: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  KycStub: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  ArrivalEntry: undefined;
  ArrivalVerify: { bookingId: string };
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
