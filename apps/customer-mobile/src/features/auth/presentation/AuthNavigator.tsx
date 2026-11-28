import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { AuthStackParamList } from './auth-navigation.types';
import { RequestOtpScreen } from './RequestOtpScreen';
import { VerifyOtpScreen } from './VerifyOtpScreen';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="RequestOtp" component={RequestOtpScreen} />
      <Stack.Screen name="VerifyOtp" component={VerifyOtpScreen} />
    </Stack.Navigator>
  );
}
