import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ArrivalVerifyScreen } from '../../arrival/presentation/ArrivalVerifyScreen';
import { ChatScreen } from '../../chat/presentation/ChatScreen';
import { ActiveJobScreen } from './ActiveJobScreen';
import { CompletionProofScreen } from './CompletionProofScreen';
import { DeclarePaymentScreen } from './DeclarePaymentScreen';
import { JobsListScreen } from './JobsListScreen';
import type { JobsStackParamList } from './jobs-navigation.types';

const Stack = createNativeStackNavigator<JobsStackParamList>();

export function JobsNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="JobsList"
        component={JobsListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ActiveJob"
        component={ActiveJobScreen}
        options={{ title: 'Active job' }}
      />
      <Stack.Screen
        name="ArrivalVerify"
        component={ArrivalVerifyScreen}
        options={{ title: 'Verify arrival' }}
      />
      <Stack.Screen
        name="CompletionProof"
        component={CompletionProofScreen}
        options={{ title: 'Completion proof' }}
      />
      <Stack.Screen
        name="DeclarePayment"
        component={DeclarePaymentScreen}
        options={{ title: 'Mark paid' }}
      />
      <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'Chat' }} />
    </Stack.Navigator>
  );
}
