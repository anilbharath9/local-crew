import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrivalEntryScreen } from '../features/arrival/presentation/ArrivalEntryScreen';
import { ArrivalVerifyScreen } from '../features/arrival/presentation/ArrivalVerifyScreen';
import { AuthNavigator } from '../features/auth/presentation/AuthNavigator';
import { SupportChatScreen } from '../features/chat/presentation/SupportChatScreen';
import {
  persistNavigationState,
  readPersistedNavigationState,
} from '../features/auth/application/navigation-persistence';
import { useOnboardingGate } from '../features/onboarding/application/useOnboardingGate';
import { KycStubScreen } from '../features/onboarding/presentation/KycStubScreen';
import { store } from '../store';
import { useAppSelector } from '../store/hooks';
import { colors, spacing, typography } from '../shared/theme/tokens';
import { MainTabNavigator } from './MainTabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const authStatus = useAppSelector((state) => state.auth.status);
  const authenticated = authStatus === 'authenticated';
  const onboarding = useOnboardingGate(authenticated);

  if (authStatus === 'unknown' || (authenticated && onboarding.status === 'loading')) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.brand.primary} />
      </View>
    );
  }

  if (authenticated && onboarding.status === 'error') {
    return (
      <View style={styles.boot}>
        <Text style={styles.errorTitle}>Unable to load KYC status</Text>
        <Text style={styles.errorBody}>{onboarding.error}</Text>
        <Pressable style={styles.retry} onPress={() => void onboarding.refresh()}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const showKyc = authenticated && onboarding.needsKyc;

  return (
    <NavigationContainer
      key={`${authStatus}-${showKyc ? 'kyc' : 'main'}`}
      initialState={
        authenticated && !showKyc ? readPersistedNavigationState() : undefined
      }
      onStateChange={(state) => {
        // Preserve last authenticated tree only — do not overwrite with Auth stack after forced logout.
        if (store.getState().auth.status === 'authenticated' && !showKyc) {
          persistNavigationState(state);
        }
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!authenticated ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : showKyc ? (
          <Stack.Screen name="KycStub">
            {() => (
              <KycStubScreen partner={onboarding.partner} onComplete={onboarding.refresh} />
            )}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabNavigator} />
            <Stack.Screen
              name="ArrivalEntry"
              component={ArrivalEntryScreen}
              options={{ headerShown: true, title: 'Arrival verification' }}
            />
            <Stack.Screen
              name="ArrivalVerify"
              component={ArrivalVerifyScreen}
              options={{ headerShown: true, title: 'Verify arrival' }}
            />
            <Stack.Screen
              name="SupportChat"
              component={SupportChatScreen}
              options={{ headerShown: true, title: 'Support' }}
            />
          </>
        )}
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
    padding: spacing.lg,
  },
  errorTitle: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  errorBody: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  retry: {
    backgroundColor: colors.brand.primary,
    borderRadius: 8,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.lg,
  },
  retryText: {
    color: colors.brand.surface,
    fontWeight: '600',
  },
});
