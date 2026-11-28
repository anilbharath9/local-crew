import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { AuthStackParamList } from './auth-navigation.types';
import { RequestOtpScreen } from './RequestOtpScreen';
import { VerifyOtpScreen } from './VerifyOtpScreen';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="RequestOtp"
        component={RequestOtpScreen}
        options={{ title: 'Sign in' }}
      />
      <Stack.Screen
        name="VerifyOtp"
        component={VerifyOtpScreen}
        options={{ title: 'Verify OTP' }}
      />
    </Stack.Navigator>
  );
}
