import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { colors, spacing, typography } from '../../../shared/theme/tokens';
import { connectLeadSocket, disconnectLeadSocket } from '../infrastructure/lead-socket';
import { fetchPartnerLeads } from '../infrastructure/leads-api';
import type { LeadRoutedSocketPayload, PartnerLeadFeedItem } from '../domain/types';
import type { LeadsStackParamList } from './leads-navigation.types';
import { LeadBanner } from './LeadBanner';
import { LeadFeedItemCard } from './LeadFeedItemCard';

export function LeadsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<LeadsStackParamList>>();
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<LeadRoutedSocketPayload | null>(null);

  const query = useQuery({
    queryKey: ['partner-leads'],
    queryFn: fetchPartnerLeads,
  });

  const refetch = query.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  useEffect(() => {
    let active = true;

    void connectLeadSocket((payload) => {
      if (!active) return;
      setBanner(payload);
      void queryClient.invalidateQueries({ queryKey: ['partner-leads'] });
    });

    return () => {
      active = false;
      disconnectLeadSocket();
    };
  }, [queryClient]);

  function openLead(leadId: string) {
    setBanner(null);
    navigation.navigate('LeadDetail', { leadId });
  }

  return (
    <View style={styles.container}>
      <LeadBanner
        visible={banner != null}
        title="New lead"
        body="A new request was routed to you. Tap to open."
        onPress={() => banner && openLead(banner.leadId)}
        onDismiss={() => setBanner(null)}
      />

      <Text style={styles.title}>Lead feed</Text>
      <Text style={styles.subtitle}>Incoming requests with SLA countdown. Customer phone stays masked.</Text>

      {query.isLoading ? (
        <ActivityIndicator color={colors.brand.primary} style={{ marginTop: spacing.lg }} />
      ) : query.isError ? (
        <Text style={styles.error}>
          {query.error instanceof Error ? query.error.message : 'Unable to load leads'}
        </Text>
      ) : (
        <FlatList
          data={query.data ?? []}
          keyExtractor={(item: PartnerLeadFeedItem) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor={colors.brand.primary}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No routed leads yet. Stay On Duty to receive new ones.</Text>
          }
          renderItem={({ item }) => (
            <LeadFeedItemCard item={item} onPress={() => openLead(item.id)} />
          )}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.brand.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  title: {
    ...typography.title,
    color: colors.brand.ink,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: colors.brand.muted,
    marginBottom: spacing.md,
  },
  list: {
    paddingBottom: spacing.xl,
  },
  empty: {
    ...typography.body,
    color: colors.brand.muted,
    marginTop: spacing.lg,
  },
  error: {
    ...typography.body,
    color: colors.brand.danger,
    marginTop: spacing.lg,
  },
});
