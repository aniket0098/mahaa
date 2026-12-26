/**
 * Employer application detail — full view of one application.
 */

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import {
  fetchApplicationHistory,
  fetchApplicationInterviews,
  scheduleInterview,
  updateApplicationStatus,
} from '@/api/applications';
import { queryKeys } from '@/api/queryKeys';
import { useQuery, useMutation } from '@tanstack/react-query';
import { colors, radius, spacing } from '@/theme/tokens';

export default function EmployerApplicationDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const applicationId = params.id;

  const [newStatus, setNewStatus] = useState<string>('submitted');
  const [statusNote, setStatusNote] = useState<string>('');
  const [interviewDate, setInterviewDate] = useState<string>('');
  const [interviewType, setInterviewType] = useState<string>('interview');
  const [interviewLocation, setInterviewLocation] = useState<string>('');
  const [interviewInstructions, setInterviewInstructions] = useState<string>('');
  const applicationQuery = useQuery({
    queryKey: queryKeys.application(applicationId ?? ''),
    queryFn: async () => {
      const { fetchApplication } = await import('@/api/applications');
      return fetchApplication(applicationId!);
    },
    enabled: !!applicationId,
  });

  const historyQuery = useQuery({
    queryKey: ['applications', applicationId, 'history'],
    queryFn: () => fetchApplicationHistory(applicationId!),
    enabled: !!applicationId,
  });

  const interviewsQuery = useQuery({
    queryKey: ['applications', applicationId, 'interviews'],
    queryFn: () => fetchApplicationInterviews(applicationId!),
    enabled: !!applicationId,
  });

  const statusMutation = useMutation({
    mutationFn: async () => {
      return updateApplicationStatus(applicationId!, {
        status: newStatus,
        recruiter_notes: statusNote || undefined,
      });
    },
    onSuccess: () => {
      setNewStatus('submitted');
      setStatusNote('');
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      return scheduleInterview(applicationId!, {
        scheduled_at: interviewDate,
        interview_type: interviewType,
        location: interviewLocation,
        employer_instructions: interviewInstructions,
      });
    },
    onSuccess: () => {
      setInterviewDate('');
      setInterviewType('interview');
      setInterviewLocation('');
      setInterviewInstructions('');
    },
  });

  const application = applicationQuery.data;
  const history = historyQuery.data ?? [];
  const interviews = interviewsQuery.data ?? [];
  const isLoading = applicationQuery.isPending || historyQuery.isPending || interviewsQuery.isPending;
  const error = applicationQuery.error instanceof Error ? applicationQuery.error.message : null;

  if (!applicationId) {
    return (
      <Screen testID="employer-application-detail-screen">
        <StatusBanner tone="error" title="Application not found" description="No application id was provided." />
      </Screen>
    );
  }

  if (!application) {
    return (
      <Screen testID="employer-application-detail-screen">
        {!!error && !isLoading ? (
          <StatusBanner
            tone="error"
            title="Application could not load"
            description={error ?? 'That application was not found.'}
          />
        ) : null}

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <AppText variant="body" tone="secondary">Loading application</AppText>
          </View>
        ) : null}
      </Screen>
    );
  }

  const statusTone: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'> = {
    submitted: 'primary',
    under_review: 'warning',
    shortlisted: 'info',
    interview: 'warning',
    selected: 'success',
    rejected: 'danger',
    withdrawn: 'neutral',
  };

  return (
    <Screen testID="employer-application-detail-screen">
      <BackButton />
      {!!error && !isLoading ? (
        <StatusBanner tone="error" title="Application could not load" description={error} />
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <AppText variant="body" tone="secondary">Loading application</AppText>
        </View>
      ) : (
        <>
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <AppText variant="h1" weight="semibold">
                Application #{application.id.slice(-6)}
              </AppText>
              <AppText variant="h3" weight="medium" tone="secondary">
                Opportunity {application.opportunity_id.slice(-6)}
              </AppText>
              <View style={styles.metaRow}>
                <AppText variant="caption" tone="tertiary">
                  Applied {new Date(application.applied_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </AppText>
                <Text style={styles.divider}>·</Text>
                <Badge tone={statusTone[application.status] ?? 'tertiary'}>
                  {application.status.replace('_', ' ')}
                </Badge>
              </View>
            </View>
            <View style={styles.statusActions}>
              <Button
                label="Change status"
                variant="ghost"
                onPress={() => void statusMutation.mutate()}
                loading={statusMutation.isPending}
                disabled={statusMutation.isPending}
              />
            </View>
          </View>

          {application.recruiter_notes && (
            <View style={styles.section}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Recruiter notes
              </AppText>
              <View style={styles.card}>
                <AppText variant="body" tone="primary" numberOfLines={0}>
                  {application.recruiter_notes}
                </AppText>
              </View>
            </View>
          )}

          <View style={styles.section}>
            <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
              Update status
            </AppText>
            <View style={styles.card}>
              <Button
                label={`Set to ${newStatus.replace('_', ' ')}`}
                variant="primary"
                onPress={() => void statusMutation.mutate()}
                loading={statusMutation.isPending}
                disabled={statusMutation.isPending || newStatus === application.status}
              />
              <Button
                label="Cancel"
                variant="ghost"
                onPress={() => {
                  setNewStatus('submitted');
                  setStatusNote('');
                }}
              />
              <TextField
                label="Recruiter notes (optional)"
                value={statusNote}
                onChangeText={setStatusNote}
              />
            </View>
          </View>

          <View style={styles.section}>
            <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
              Schedule interview
            </AppText>
            <View style={styles.card}>
              <TextField
                label="Date & time (ISO)"
                value={interviewDate}
                onChangeText={setInterviewDate}
              />
              <TextField
                label="Type"
                value={interviewType}
                onChangeText={setInterviewType}
              />
              <TextField
                label="Location / meeting info"
                value={interviewLocation}
                onChangeText={setInterviewLocation}
              />
              <TextField
                label="Employer instructions"
                value={interviewInstructions}
                onChangeText={setInterviewInstructions}
                multiline
                numberOfLines={3}
              />
              <Button
                label="Schedule interview"
                variant="primary"
                onPress={() => void scheduleMutation.mutate()}
                loading={scheduleMutation.isPending}
                disabled={scheduleMutation.isPending || !interviewDate}
              />
              <Button
                label="Cancel"
                variant="ghost"
                onPress={() => {
                  setInterviewDate('');
                  setInterviewType('interview');
                  setInterviewLocation('');
                  setInterviewInstructions('');
                }}
              />
            </View>
          </View>

          {history.length > 0 && (
            <View style={styles.section}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Status history
              </AppText>
              <View style={styles.historyList}>
                {history.map((h) => (
                  <View key={h.id} style={styles.historyItem}>
                    <AppText variant="caption" tone="tertiary">
                      {new Date(h.created_at).toLocaleDateString()}
                    </AppText>
                    <AppText variant="body" tone="primary">
                      {h.previous_status?.replace('_', ' ')} → {h.new_status.replace('_', ' ')}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      by {h.changed_by_id.slice(-6)}
                    </AppText>
                    {h.message && (
                      <AppText variant="caption" tone="secondary" style={styles.historyNote}>
                        {h.message}
                      </AppText>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}

          {interviews.length > 0 && (
            <View style={styles.section}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Interviews
              </AppText>
              <View style={styles.interviewList}>
                {interviews.map((iv) => (
                  <View key={iv.id} style={styles.interviewItem}>
                    <AppText variant="body" tone="primary">
                      {new Date(iv.scheduled_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {iv.interview_type ?? 'Interview'}
                    </AppText>
                    {iv.location && (
                      <AppText variant="caption" tone="secondary">
                        {iv.location}
                      </AppText>
                    )}
                    <AppText variant="caption" tone={iv.candidate_confirmed ? 'success' : 'warning'}>
                      {iv.candidate_confirmed ? 'Confirmed by candidate' : 'Pending confirmation'}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  divider: {
    color: colors.colorTextTertiary,
  },
  statusActions: {
    alignSelf: 'flex-start',
  },
  section: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.colorBgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.colorBorder,
    padding: spacing.md,
  },
  historyList: {
    gap: spacing.sm,
  },
  historyItem: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.colorBgSurface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.colorBorder,
  },
  historyNote: {
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  interviewList: {
    gap: spacing.sm,
  },
  interviewItem: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.colorBgSurface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.colorBorder,
  },
});