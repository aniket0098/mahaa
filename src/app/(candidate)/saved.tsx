/**
 * Saved tab — shortlist of saved opportunities.
 *
 * Shows the candidate's saved opportunities from `GET /saved`,
 * filtered to opportunity resources, with save/unsave controls
 * and navigation to job details.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Button } from '@/components/ui/Button';
import { fetchSavedItems, unsaveItem } from '@/api/saved';
import { queryKeys } from '@/api/queryKeys';
import { useQuery, useMutation } from '@tanstack/react-query';
import { colors, spacing } from '@/theme/tokens';

export default function CandidateSavedScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const savedQuery = useQuery({
    queryKey: queryKeys.saved(),
    queryFn: () => fetchSavedItems(),
  });

  const unsaveMutation = useMutation({
    mutationFn: (savedItemId: string) => unsaveItem(savedItemId),
    onSuccess: () => {
      void savedQuery.refetch();
    },
  });

  const savedItems = useMemo(() => savedQuery.data ?? [], [savedQuery.data]);
  const opportunitySaves = useMemo(
    () => savedItems.filter((item) => item.resource_type === 'opportunity'),
    [savedItems],
  );

  const isLoading = savedQuery.isPending;
  const error = savedQuery.error instanceof Error ? savedQuery.error.message : null;

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void savedQuery.refetch().finally(() => setRefreshing(false));
  }, [savedQuery]);

  const handleUnsave = useCallback(
    (savedItemId: string) => {
      void unsaveMutation.mutate(savedItemId);
    },
    [unsaveMutation],
  );

  const handlePress = useCallback(
    (opportunityId: string) => {
      void router.push(`/jobs/${opportunityId}` as never);
    },
    [router],
  );

  if (!!error && !isLoading) {
    return (
      <Screen testID="saved-screen">
        <BackButton />
        <StatusBanner
          tone="error"
          title="Saved items could not load"
          description={error}
          onRetry={handleRefresh}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="saved-screen">
      <BackButton />
      {!!error && !isLoading ? (
        <StatusBanner
          tone="error"
          title="Saved items could not load"
          description={error}
          onRetry={handleRefresh}
        />
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <AppText variant="body" tone="secondary">Loading saved items</AppText>
        </View>
      ) : opportunitySaves.length === 0 ? (
        <View style={styles.emptyContainer}>
          <AppText variant="body" tone="secondary" style={styles.emptyText}>
            You haven&rsquo;t saved any opportunities yet.
          </AppText>
        </View>
      ) : (
        <FlatList
          data={opportunitySaves}
          renderItem={({ item }) => (
            <SavedItemCard
              savedItem={item}
              onUnsave={handleUnsave}
              onPress={handlePress}
            />
          )}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing || isLoading} onRefresh={handleRefresh} />
          }
        />
      )}

      <AppText variant="caption" tone="tertiary" style={styles.countText}>
        {opportunitySaves.length} saved opportunity{
          opportunitySaves.length === 1 ? '' : 's'
        }
      </AppText>
    </Screen>
  );
}

function SavedItemCard({
  savedItem,
  onUnsave,
  onPress,
}: {
  savedItem: any;
  onUnsave: (id: string) => void;
  onPress: (id: string) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <AppText variant="body" weight="semibold" tone="primary" numberOfLines={1}>
          Saved opportunity
        </AppText>
        <AppText variant="caption" tone="secondary">
          {new Date(savedItem.created_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </AppText>
      </View>
      <View style={styles.cardActions}>
        <Button
          label="View details"
          variant="ghost"
          onPress={() => void onPress(savedItem.resource_id)}
        />
        <Button
          label="Unsave"
          variant="danger"
          onPress={() => void onUnsave(savedItem.id)}
          loading={false}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: spacing.md,
  },
  listContent: {
    paddingHorizontal: spacing.pagePadding,
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  countText: {
    paddingHorizontal: spacing.pagePadding,
    marginTop: spacing.sm,
  },
  card: {
    backgroundColor: colors.colorBgSurface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.colorBorder,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});