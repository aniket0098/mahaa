/**
 * Applications tab — submission tracking.
 *
 * Shows the candidate's real applications from `GET /applications`,
 * with status breakdown, pull-to-refresh, and navigation to job details.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Button } from '@/components/ui/Button';
import { fetchApplications, withdrawApplication } from '@/api/applications';
import { queryKeys } from '@/api/queryKeys';
import { useQuery, useMutation } from '@tanstack/react-query';
import { colors, radius, spacing } from '@/theme/tokens';
import type { TextTone } from '@/components/ui/AppText';

export default function CandidateApplicationsScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  const applicationsQuery = useQuery({
    queryKey: queryKeys.applications(),
    queryFn: () => fetchApplications(),
  });

  const withdrawMutation = useMutation({
    mutationFn: (applicationId: string) => withdrawApplication(applicationId),
    onSuccess: () => {
      void applicationsQuery.refetch();
    },
  });

  const applications = useMemo(
    () => applicationsQuery.data?.items ?? [],
    [applicationsQuery.data],
  );
  const total = applicationsQuery.data?.total ?? applications.length;
  const isLoading = applicationsQuery.isPending;
  const error = applicationsQuery.error instanceof Error ? applicationsQuery.error.message : null;

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const app of applications) {
      counts[app.status] = (counts[app.status] ?? 0) + 1;
    }
    return counts;
  }, [applications]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void applicationsQuery.refetch().finally(() => setRefreshing(false));
  }, [applicationsQuery]);

  const handleWithdraw = useCallback(
    (applicationId: string) => {
      void withdrawMutation.mutate(applicationId);
    },
    [withdrawMutation],
  );

  const handlePress = useCallback(
    (applicationId: string) => {
      void router.push(`/jobs/${applicationId}` as never);
    },
    [router],
  );

  if (!!error && !isLoading) {
    return (
      <Screen testID="applications-screen">
        <BackButton />
        <StatusBanner
          tone="error"
          title="Applications could not load"
          description={error}
          onRetry={handleRefresh}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="applications-screen">
      <BackButton />
      <View style={styles.summaryRow}>
        <StatChip label="Total" value={total} tone="primary" />
        <StatChip label="Submitted" value={statusCounts.submitted ?? 0} tone="secondary" />
        <StatChip label="Under review" value={statusCounts.under_review ?? 0} tone="warning" />
        <StatChip label="Interview" value={statusCounts.interview ?? 0} tone="accent" />
        <StatChip label="Selected" value={statusCounts.selected ?? 0} tone="success" />
        <StatChip label="Rejected" value={statusCounts.rejected ?? 0} tone="danger" />
      </View>

      {!!error && !isLoading ? (
        <StatusBanner
          tone="error"
          title="Applications could not load"
          description={error}
          onRetry={handleRefresh}
        />
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <AppText variant="body" tone="secondary">Loading applications</AppText>
        </View>
      ) : applications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <AppText variant="body" tone="secondary" style={styles.emptyText}>
            You haven&rsquo;t applied to any opportunities yet.
          </AppText>
        </View>
      ) : (
        <FlatList
          data={applications}
          renderItem={({ item }) => (
            <ApplicationCard
              application={item}
              onWithdraw={handleWithdraw}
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
        {total} application{total === 1 ? '' : 's'}
      </AppText>
    </Screen>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <View style={styles.statChip}>
      <AppText variant="caption" tone="tertiary" style={styles.statLabel}>
        {label}
      </AppText>
      <AppText variant="h2" weight="bold" tone={tone as any} style={styles.statValue}>
        {value}
      </AppText>
    </View>
  );
}

function ApplicationCard({
  application,
  onWithdraw,
  onPress,
}: {
  application: any;
  onWithdraw: (id: string) => void;
  onPress: (id: string) => void;
}) {
  const statusTone: Record<string, TextTone> = {
    submitted: 'secondary',
    under_review: 'warning',
    shortlisted: 'accent',
    interview: 'accent',
    selected: 'success',
    rejected: 'danger',
    withdrawn: 'tertiary',
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitle}>
          <AppText variant="body" weight="semibold" tone="primary" numberOfLines={1}>
            Application #{application.id.slice(-6)}
          </AppText>
          <AppText variant="caption" tone="secondary">
            {new Date(application.applied_at).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </AppText>
        </View>
        <View style={styles.cardStatus}>
          <AppText
            variant="caption"
            weight="semibold"
            tone={statusTone[application.status] ?? 'tertiary'}
          >
            {application.status.replace('_', ' ')}
          </AppText>
        </View>
      </View>

      {application.withdrawn_at ? (
        <AppText variant="caption" tone="danger" style={styles.withdrawnText}>
          Withdrawn on {new Date(application.withdrawn_at).toLocaleDateString()}
        </AppText>
      ) : null}

      <View style={styles.cardActions}>
        <Button
          label="View details"
          variant="ghost"
          onPress={() => void onPress(application.opportunity_id)}
        />
        {!application.withdrawn_at && (
          <Button
            label="Withdraw"
            variant="danger"
            onPress={() => void onWithdraw(application.id)}
            loading={false}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statChip: {
    flex: 1,
    minWidth: 90,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.colorBgSurface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.colorBorder,
  },
  statLabel: {
    marginBottom: spacing.xs,
  },
  statValue: {
    textAlign: 'center',
  },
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
    borderRadius: radius.card,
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
  cardTitle: {
    flex: 1,
  },
  cardStatus: {
    alignSelf: 'flex-start',
  },
  withdrawnText: {
    marginBottom: spacing.sm,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});