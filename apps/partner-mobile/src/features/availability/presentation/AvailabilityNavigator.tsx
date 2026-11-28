import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { AvailabilityHomeScreen } from './AvailabilityHomeScreen';
import { LocalityScreen } from './LocalityScreen';
import { StaffDetailScreen } from './StaffDetailScreen';
import { TeamRosterScreen } from './TeamRosterScreen';
import { VacationsScreen } from './VacationsScreen';
import { WorkingHoursScreen } from './WorkingHoursScreen';
import type { AvailabilityStackParamList } from './availability-navigation.types';

const Stack = createNativeStackNavigator<AvailabilityStackParamList>();

export function AvailabilityNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="AvailabilityHome"
        component={AvailabilityHomeScreen}
        options={{ title: 'Availability' }}
      />
      <Stack.Screen name="WorkingHours" component={WorkingHoursScreen} options={{ title: 'Working hours' }} />
      <Stack.Screen name="Vacations" component={VacationsScreen} options={{ title: 'Vacations' }} />
      <Stack.Screen name="Locality" component={LocalityScreen} options={{ title: 'Locality' }} />
      <Stack.Screen name="TeamRoster" component={TeamRosterScreen} options={{ title: 'Staff roster' }} />
      <Stack.Screen name="StaffDetail" component={StaffDetailScreen} options={{ title: 'Staff' }} />
    </Stack.Navigator>
  );
}
