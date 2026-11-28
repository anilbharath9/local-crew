import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bootstrapSession } from '../features/auth/application/session';
import { useOfflineQueueSync } from '../features/offline-queue/application/useOfflineQueueSync';
import { RootNavigator } from '../navigation/RootNavigator';
import { AppProviders } from './providers';

function AppBootstrap() {
  useEffect(() => {
    void bootstrapSession();
  }, []);
  useOfflineQueueSync();
  return (
    <>
      <RootNavigator />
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
