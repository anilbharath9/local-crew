import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ChatScreen } from '../../chat/presentation/ChatScreen';
import type { LeadsStackParamList } from './leads-navigation.types';
import { LeadDetailScreen } from './LeadDetailScreen';
import { LeadsScreen } from './LeadsScreen';

const Stack = createNativeStackNavigator<LeadsStackParamList>();

export function LeadsNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="LeadFeed"
        component={LeadsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="LeadDetail"
        component={LeadDetailScreen}
        options={{ title: 'Lead detail' }}
      />
      <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'Chat' }} />
    </Stack.Navigator>
  );
}
