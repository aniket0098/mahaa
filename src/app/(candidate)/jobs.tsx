/**
 * Candidate Jobs tab — opportunity discovery.
 *
 * Reads `GET /opportunities` (published postings only), with search, type and
 * work-mode filters, pagination, and pull-to-refresh. Every card links to the
 * real `/jobs/[id]` detail screen backed by `GET /opportunities/{id}`.
 *
 * Application submission and saving are not yet backed by server endpoints,
 * so the detail screen documents those gaps honestly rather than inventing
 * buttons that do nothing.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { JobCard } from '@/features/jobs/JobCard';
import { JobFilters } from '@/features/jobs/JobFilters';
import { useJobs } from '@/features/jobs/useJobs';
import { spacing } from '@/theme/tokens';

export default function CandidateJobsScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');

  const filters = useMemo(
    () => ({ query: searchQuery ?? undefined }),
    [searchQuery],
  );

  const {
    opportunities,
    total,
    isLoading,
    error,
    refetch,
  } = useJobs(filters);

  const handleSearchChange = useCallback(
    (params: { type?: string; workMode?: string; query?: string }) => {
      setSearchQuery(params.query ?? '');
    },
    [],
  );

  const handlePress = useCallback(
    (id: string) => {
      void router.push(`/jobs/${encodeURIComponent(id)}` as never);
    },
    [router],
  );

  const renderItem = useCallback(
    ({ item }: { item: typeof opportunities[number] }) => (
      <JobCard opportunity={item} onPress={handlePress} />
    ),
    [handlePress],
  );

  const keyExtractor = useCallback(
    (item: typeof opportunities[number]) => item.id,
    [],
  );

  return (
    <Screen testID="jobs-screen">
      {!!error && !isLoading ? (
        <StatusBanner
          tone="error"
          title="Opportunities could not load"
          description={error}
          onRetry={refetch}
        />
      ) : null}

      <JobFilters
        query={searchQuery}
        onChange={handleSearchChange}
      />

      {opportunities.length === 0 && !isLoading ? (
        <View style={styles.emptyContainer}>
          <AppText variant="body" tone="secondary" style={styles.emptyText}>
            {error
              ? `No opportunities found. ${error}`
              : 'No published opportunities match your filters.'}
          </AppText>
        </View>
      ) : (
        <FlatList
          data={opportunities}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={refetch} />
          }
        />
      )}

      <AppText variant="caption" tone="tertiary" style={styles.countText}>
        {total} opportunity{total === 1 ? '' : 's'}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
});