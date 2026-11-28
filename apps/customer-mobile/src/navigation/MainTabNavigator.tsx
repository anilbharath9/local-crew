import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AccountScreen } from '../features/account/presentation/AccountScreen';
import { BookingsScreen } from '../features/bookings/presentation/BookingsScreen';
import { HomeScreen } from '../features/home/presentation/HomeScreen';
import { SearchScreen } from '../features/search/presentation/SearchScreen';
import type { MainTabParamList } from './types';
import { SevaTabBar } from './SevaTabBar';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <SevaTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Bookings" component={BookingsScreen} />
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}
