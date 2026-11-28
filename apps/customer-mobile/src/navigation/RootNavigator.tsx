import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AuthNavigator } from '../features/auth/presentation/AuthNavigator';
import { IntentResumeScreen } from '../features/auth/presentation/IntentResumeScreen';
import { BookingCreateScreen } from '../features/bookings/presentation/BookingCreateScreen';
import { BookingTimelineScreen } from '../features/bookings/presentation/BookingTimelineScreen';
import { ChatScreen } from '../features/chat/presentation/ChatScreen';
import { SupportChatScreen } from '../features/chat/presentation/SupportChatScreen';
import { LeadCreateScreen } from '../features/leads/presentation/LeadCreateScreen';
import { CategorySearchScreen } from '../features/search/presentation/CategorySearchScreen';
import { ProviderDetailScreen } from '../features/search/presentation/ProviderDetailScreen';
import { useAppSelector } from '../store/hooks';
import { colors } from '../shared/theme/tokens';
import { MainTabNavigator } from './MainTabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Customer App stays browsable while anonymous (Req 3.1).
 * Auth is a modal stack opened only for gated actions (Req 3.2).
 */
export function RootNavigator() {
  const status = useAppSelector((state) => state.auth.status);

  if (status === 'unknown') {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.brand.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.brand.primary },
          headerTintColor: colors.brand.surface,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.brand.surface },
        }}
      >
        <Stack.Screen
          name="MainTabs"
          component={MainTabNavigator}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="CategorySearch"
          component={CategorySearchScreen}
          options={({ route }) => ({ title: route.params.categoryName })}
        />
        <Stack.Screen
          name="ProviderDetail"
          component={ProviderDetailScreen}
          options={{ title: 'Provider' }}
        />
        <Stack.Screen
          name="IntentResume"
          component={IntentResumeScreen}
          options={{ title: 'Continue' }}
        />
        <Stack.Screen
          name="LeadCreate"
          component={LeadCreateScreen}
          options={{ title: 'Create lead' }}
        />
        <Stack.Screen
          name="BookingCreate"
          component={BookingCreateScreen}
          options={{ title: 'Book service' }}
        />
        <Stack.Screen
          name="BookingTimeline"
          component={BookingTimelineScreen}
          options={{ title: 'Booking timeline' }}
        />
        <Stack.Screen
          name="Chat"
          component={ChatScreen}
          options={{ title: 'Chat' }}
        />
        <Stack.Screen
          name="SupportChat"
          component={SupportChatScreen}
          options={{ title: 'Support' }}
        />
        <Stack.Screen
          name="Auth"
          component={AuthNavigator}
          options={{ headerShown: false, presentation: 'modal' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.surface,
  },
});
