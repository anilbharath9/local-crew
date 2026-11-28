import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AccountScreen } from '../features/account/presentation/AccountScreen';
import { AvailabilityNavigator } from '../features/availability/presentation/AvailabilityNavigator';
import { DashboardScreen } from '../features/dashboard/presentation/DashboardScreen';
import { EarningsScreen } from '../features/earnings/presentation/EarningsScreen';
import { JobsNavigator } from '../features/jobs/presentation/JobsNavigator';
import { LeadsNavigator } from '../features/leads/presentation/LeadsNavigator';
import { colors } from '../shared/theme/tokens';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: colors.tabs.active,
        tabBarInactiveTintColor: colors.tabs.inactive,
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen
        name="Leads"
        component={LeadsNavigator}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="Jobs"
        component={JobsNavigator}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="Availability"
        component={AvailabilityNavigator}
        options={{ headerShown: false, title: 'Availability' }}
      />
      <Tab.Screen name="Earnings" component={EarningsScreen} />
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}
