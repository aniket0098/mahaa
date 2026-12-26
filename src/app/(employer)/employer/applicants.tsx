/**
 * Employer applicants — real application pipeline.
 *
 * Lists all applications received for opportunities owned by the caller's
 * company, with filters by status.
 */

import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/ui/AppText';
import type { TextTone } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Button } from '@/components/ui/Button';
import { fetchEmployerApplications } from '@/api/applications';
import { queryKeys } from '@/api/queryKeys';
import { useQuery } from '@tanstack/react-query';
import { colors, radius, spacing } from '@/theme/tokens';

export default function EmployerApplicantsScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  const applicationsQuery = useQuery({
    queryKey: queryKeys.applications(),
    queryFn: () => fetchEmployerApplications({ status: statusFilter }),
  });

  const applications = useMemo(
    () => applicationsQuery.data ?? [],
    [applicationsQuery.data],
  );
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

  const handleStatusFilter = useCallback((status: string | undefined) => {
    setStatusFilter(status);
    void applicationsQuery.refetch();
  }, [applicationsQuery]);

  const handlePress = useCallback(
    (applicationId: string) => {
      void router.push('/employer/applicants/' + applicationId as never);
    },
    [router],
  );

  if (!!error && !isLoading) {
    return (
      <Screen testID="employer-applicants-screen">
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
    <Screen testID="employer-applicants-screen">
      <View style={styles.filterRow}>
        <FilterChip
          label="All"
          value={undefined}
          selected={statusFilter === undefined}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Submitted"
          value="submitted"
          selected={statusFilter === 'submitted'}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Under review"
          value="under_review"
          selected={statusFilter === 'under_review'}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Shortlisted"
          value="shortlisted"
          selected={statusFilter === 'shortlisted'}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Interview"
          value="interview"
          selected={statusFilter === 'interview'}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Selected"
          value="selected"
          selected={statusFilter === 'selected'}
          onPress={handleStatusFilter}
        />
        <FilterChip
          label="Rejected"
          value="rejected"
          selected={statusFilter === 'rejected'}
          onPress={handleStatusFilter}
        />
      </View>

      <View style={styles.summaryRow}>
        <StatChip label="Total" value={applications.length} tone="primary" />
        <StatChip label="Submitted" value={statusCounts.submitted ?? 0} tone="secondary" />
        <StatChip label="Shortlisted" value={statusCounts.shortlisted ?? 0} tone="accent" />
        <StatChip label="Interview" value={statusCounts.interview ?? 0} tone="warning" />
        <StatChip label="Selected" value={statusCounts.selected ?? 0} tone="success" />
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
            You haven&rsquo;t received any applications yet.
          </AppText>
        </View>
      ) : (
        <FlatList
          data={applications}
          renderItem={({ item }) => (
            <ApplicationCard application={item} onPress={handlePress} />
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
        {applications.length} application{applications.length === 1 ? '' : 's'}
      </AppText>
    </Screen>
  );
}

function FilterChip({
  label,
  value,
  selected,
  onPress,
}: {
  label: string;
  value: string | undefined;
  selected: boolean;
  onPress: (value: string | undefined) => void;
}) {
  return (
    <Button
      label={label}
      variant={selected ? 'primary' : 'ghost'}
      onPress={() => void onPress(value)}
      style={styles.filterChip}
    />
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
  onPress,
}: {
  application: any;
  onPress: (id: string) => void;
}) {
  const statusTone: Record<string, TextTone> = {
    submitted: 'secondary',
    under_review: 'warning',
    shortlisted: 'accent',
    interview: 'warning',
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

      <View style={styles.cardBody}>
        <AppText variant="caption" tone="tertiary" style={styles.opportunityLabel}>
          Opportunity {application.opportunity_id.slice(-6)}
        </AppText>
        <AppText variant="body" tone="primary" numberOfLines={1}>
          {application.opportunity_id}
        </AppText>
      </View>

      <View style={styles.cardActions}>
        <Button
          label="View details"
          variant="ghost"
          onPress={() => void onPress(application.id)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  filterChip: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
  },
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
  cardBody: {
    marginBottom: spacing.sm,
  },
  opportunityLabel: {
    marginBottom: spacing.xs,
  },
  cardActions: {
    gap: spacing.sm,
  },
});
