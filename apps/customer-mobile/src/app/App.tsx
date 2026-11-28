import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bootstrapSession } from '../features/auth/application/session';
import { useCustomerRealtime } from '../features/realtime/application/useCustomerRealtime';
import { ToastBanner } from '../features/realtime/presentation/ToastBanner';
import { RootNavigator } from '../navigation/RootNavigator';
import { AppProviders } from './providers';

function AppBootstrap() {
  useEffect(() => {
    void bootstrapSession();
  }, []);
  useCustomerRealtime();

  return (
    <>
      <RootNavigator />
      <ToastBanner />
      <StatusBar style="dark" />
    </>
  );
}

export function App() {
  return (
    <SafeAreaProvider>
      <AppProviders>
        <AppBootstrap />
      </AppProviders>
    </SafeAreaProvider>
  );
}
