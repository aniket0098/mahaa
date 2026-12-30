/**
 * Job details ΓÇö real opportunity detail backed by `GET /opportunities/{id}`.
 *
 * Shows title, company, location, compensation, work mode, employment type,
 * requirements (skills with kind/importance), description, responsibilities,
 * and deadline. Includes an explainable skill-match comparison against the
 * candidate's own profile skills.
 *
 * Application submission and saving are not yet backed by server endpoints,
 * so those actions are documented honestly rather than implemented as
 * non-functional buttons.
 */

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackButton } from '@/components/ui/BackButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TextField } from '@/components/ui/TextField';
import { JobMatchScore, computeMatch } from '@/features/jobs/JobMatchScore';
import { fetchOpportunity } from '@/api/opportunities';
import { fetchMySkills } from '@/api/profile';
import { submitApplication, withdrawApplication } from '@/api/applications';
import { saveItem, unsaveItem, fetchSavedItems } from '@/api/saved';
import { queryKeys } from '@/api/queryKeys';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { colors, radius, spacing } from '@/theme/tokens';
import type { CandidateSkillRead, Page } from '@/types/profile';

export default function JobDetailsScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const queryClient = useQueryClient();

  const opportunityQuery = useQuery({
    queryKey: queryKeys.opportunity(id ?? ''),
    queryFn: () => fetchOpportunity(id!),
    enabled: !!id,
  });

  const skillsQuery = useQuery<Page<CandidateSkillRead>>({
    queryKey: queryKeys.mySkills,
    queryFn: () => fetchMySkills(),
  });

  const opportunity = opportunityQuery.data;
  const candidateSkills = useMemo(
    () => skillsQuery.data?.items ?? [],
    [skillsQuery.data?.items],
  );

  const match = useMemo(
    () =>
      opportunity
        ? computeMatch(candidateSkills, opportunity.requirements)
        : null,
    [opportunity, candidateSkills],
  );

  const isLoading = opportunityQuery.isPending || skillsQuery.isPending;
  const error =
    opportunityQuery.error instanceof Error
      ? opportunityQuery.error.message
      : skillsQuery.error instanceof Error
      ? skillsQuery.error.message
      : null;

  // Application form state
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [coverLetter, setCoverLetter] = useState('');
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applySubmitting, setApplySubmitting] = useState(false);

  // Save/unsave state
  const isSaved = opportunity?.is_saved ?? false;
  const [saveSubmitting, setSaveSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Apply mutation
  const applyMutation = useMutation({
    mutationFn: () =>
      submitApplication(id!, coverLetter || undefined),
    onSuccess: (data) => {
      setApplySubmitting(false);
      setShowApplyForm(false);
      setCoverLetter('');
      setApplyError(null);
      // Invalidate opportunity so my_application_id is refreshed
      void queryClient.invalidateQueries({ queryKey: queryKeys.opportunity(id!) });
      // Invalidate applications list
      void queryClient.invalidateQueries({ queryKey: queryKeys.applications() });
    },
    onError: (error: Error) => {
      setApplySubmitting(false);
      setApplyError(error.message);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: () => {
      if (!opportunity?.my_application_id) {
        throw new Error('No application was found to withdraw.');
      }
      return withdrawApplication(opportunity.my_application_id);
    },
    onSuccess: () => {
      setApplySubmitting(false);
      setApplyError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.opportunity(id!) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.applications() });
    },
    onError: (error: Error) => {
      setApplySubmitting(false);
      setApplyError(error.message);
    },
  });

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: () => saveItem({ resource_type: 'opportunity', resource_id: id! }),
    onSuccess: () => {
      setSaveSubmitting(false);
      setSaveError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.opportunity(id!) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.saved() });
    },
    onError: (error: Error) => {
      setSaveSubmitting(false);
      setSaveError(error.message);
    },
  });

  // Unsave mutation
  const unsaveMutation = useMutation({
    mutationFn: async () => {
      // Find the saved item id for this opportunity
      const savedItems = await fetchSavedItems();
      const saved = savedItems.find(
        (item) => item.resource_type === 'opportunity' && item.resource_id === id
      );
      if (!saved) return;
      await unsaveItem(saved.id);
    },
    onSuccess: () => {
      setSaveSubmitting(false);
      setSaveError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.opportunity(id!) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.saved() });
    },
    onError: (error: Error) => {
      setSaveSubmitting(false);
      setSaveError(error.message);
    },
  });

  const hasApplied = !!opportunity?.my_application_id;

  if (!id) {
    return (
      <Screen testID="job-details-screen">
        <StatusBanner
          tone="error"
          title="Job not found"
          description="No opportunity id was provided."
        />
      </Screen>
    );
  }

  if (!opportunity) {
    return (
      <Screen testID="job-details-screen">
        <StatusBanner
          tone="error"
          title="Opportunity could not load"
          description={error ?? 'That opportunity was not found.'}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="job-details-screen">
      <BackButton />
      {!!error && !isLoading ? (
        <StatusBanner
          tone="error"
          title="Opportunity could not load"
          description={error}
        />
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <AppText variant="body" tone="secondary">Loading opportunityΓÇª</AppText>
        </View>
      ) : (
        <>
          <View style={styles.headerRow}>
            <Avatar
              name={opportunity.company.name}
              src={opportunity.company.logo_url ?? null}
              size={56}
            />
            <View style={styles.headerText}>
              <AppText variant="h1" weight="semibold">
                {opportunity.title}
              </AppText>
              <AppText variant="h3" weight="medium" tone="secondary">
                {opportunity.company.name}
              </AppText>
              <View style={styles.companyMeta}>
                <AppText variant="caption" tone="tertiary">
                  {opportunity.company.industry ?? 'Industry not specified'}
                </AppText>
                <Text style={styles.divider}>┬╖</Text>
                <AppText variant="caption" tone="tertiary">
                  {opportunity.company.location ?? 'Location not specified'}
                </AppText>
              </View>
            </View>
            <View style={styles.typeBadge}>
              <Badge tone="primary">
                {opportunity.opportunity_type.charAt(0).toUpperCase() +
                  opportunity.opportunity_type.slice(1)}
              </Badge>
            </View>
          </View>

          <View style={styles.metaSection}>
            <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
              Details
            </AppText>
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <AppText variant="caption" tone="tertiary" style={styles.metaLabel}>
                  Location
                </AppText>
                <AppText variant="body" tone="primary">
                  {opportunity.location ?? 'Not specified'}
                </AppText>
              </View>
              <View style={styles.metaItem}>
                <AppText variant="caption" tone="tertiary" style={styles.metaLabel}>
                  Work mode
                </AppText>
                <AppText variant="body" tone="primary">
                  {opportunity.work_mode
                    ? opportunity.work_mode.charAt(0).toUpperCase() +
                      opportunity.work_mode.slice(1)
                    : 'Not specified'}
                </AppText>
              </View>
              <View style={styles.metaItem}>
                <AppText variant="caption" tone="tertiary" style={styles.metaLabel}>
                  Employment type
                </AppText>
                <AppText variant="body" tone="primary">
                  {opportunity.employment_type
                    ? opportunity.employment_type.charAt(0).toUpperCase() +
                      opportunity.employment_type.slice(1)
                    : 'Not specified'}
                </AppText>
              </View>
            </View>
          </View>

          {opportunity.comp_min != null || opportunity.comp_max != null ? (
            <View style={styles.metaSection}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Compensation
              </AppText>
              <View style={styles.compRow}>
                <AppIcon name={{ ios: 'tag', android: 'tag' }} size={16} color={colors.colorTextTertiary} />
                <AppText variant="body" tone="primary">
                  {opportunity.comp_min != null && opportunity.comp_max != null
                    ? `${opportunity.comp_min.toLocaleString()}ΓÇô${opportunity.comp_max.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`
                    : opportunity.comp_min != null
                    ? `From ${opportunity.comp_min.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`
                    : `Up to ${opportunity.comp_max!.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`}
                </AppText>
              </View>
            </View>
          ) : null}

          {opportunity.deadline ? (
            <View style={styles.metaSection}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Application deadline
              </AppText>
              <AppText variant="body" tone="primary">
                {new Date(opportunity.deadline).toLocaleDateString(undefined, {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </AppText>
            </View>
          ) : null}

          <View style={styles.requirementsSection}>
            <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
              Requirements
            </AppText>
            {opportunity.requirements.length > 0 ? (
              <View style={styles.requirementList}>
                {opportunity.requirements.map((req) => (
                  <View key={req.id} style={styles.requirementRow}>
                    <Badge
                      tone={req.kind === 'required' ? 'danger' : 'info'}
                      style={styles.kindBadge}
                    >
                      {req.kind.charAt(0).toUpperCase() + req.kind.slice(1)}
                    </Badge>
                    <View style={styles.requirementText}>
                      <AppText variant="body" tone="primary">
                        {req.skill_name}
                      </AppText>
                      {req.min_level ? (
                        <AppText variant="caption" tone="secondary">
                          {req.min_level}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <AppText variant="body" tone="secondary">
                No specific requirements listed.
              </AppText>
            )}
          </View>

          {match && match.score != null && (
            <JobMatchScore
              candidateSkills={candidateSkills}
              opportunityRequirements={opportunity.requirements}
            />
          )}

          <View style={styles.descriptionSection}>
            <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
              Description
            </AppText>
            <AppText variant="body" tone="primary" numberOfLines={0}>
              {opportunity.description ?? 'No description provided.'}
            </AppText>
          </View>

          {opportunity.responsibilities ? (
            <View style={styles.descriptionSection}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Responsibilities
              </AppText>
              <AppText variant="body" tone="primary" numberOfLines={0}>
                {opportunity.responsibilities}
              </AppText>
            </View>
          ) : null}

          {opportunity.requirements_text ? (
            <View style={styles.descriptionSection}>
              <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
                Requirements summary
              </AppText>
              <AppText variant="body" tone="primary" numberOfLines={0}>
                {opportunity.requirements_text}
              </AppText>
            </View>
          ) : null}

          <View style={styles.actionSection}>
            {/* Application status indicator */}
            {hasApplied && !applySubmitting ? (
              <View style={styles.statusChip}>
                <AppText variant="caption" weight="semibold" tone="success">
                  Application submitted
                </AppText>
              </View>
            ) : null}

            {saveError ? (
              <StatusBanner
                tone="error"
                title="Couldn't update saved status"
                description={saveError}
                onRetry={() => {
                  setSaveError(null);
                  setSaveSubmitting(true);
                  if (isSaved) void unsaveMutation.mutate();
                  else void saveMutation.mutate();
                }}
              />
            ) : null}

            <View style={styles.actionRow}>
              {showApplyForm ? (
                <View style={styles.applyForm}>
                  <View style={styles.coverLetterFieldWrapper}>
                    <TextField
                      label="Cover letter"
                      value={coverLetter}
                      onChangeText={setCoverLetter}
                      multiline
                      numberOfLines={4}
                      error={applyError}
                    />
                  </View>
                  <View style={styles.applyFormActions}>
                    <Button
                      label="Cancel"
                      variant="ghost"
                      onPress={() => {
                        setShowApplyForm(false);
                        setCoverLetter('');
                        setApplyError(null);
                      }}
                    />
                    <Button
                      label="Submit application"
                      variant="primary"
                      onPress={() => {
                        setApplyError(null);
                        setApplySubmitting(true);
                        void applyMutation.mutate();
                      }}
                      loading={applySubmitting || applyMutation.isPending}
                      disabled={applySubmitting || applyMutation.isPending}
                    />
                  </View>
                </View>
              ) : (
                <>
                  <Button
                    label="Apply"
                    onPress={() => {
                      setShowApplyForm(true);
                      setApplyError(null);
                    }}
                    disabled={hasApplied || applyMutation.isPending || applySubmitting}
                  />
                  {hasApplied ? (
                    <Button
                      label="Withdraw"
                      variant="danger"
                      onPress={() => {
                        setApplySubmitting(true);
                        setApplyError(null);
                        void withdrawMutation.mutate();
                      }}
                      disabled={withdrawMutation.isPending || applySubmitting}
                    />
                  ) : null}
                </>
              )}
              <Button
                label={isSaved ? 'Unsave' : 'Save'}
                variant="ghost"
                onPress={() => {
                  setSaveSubmitting(true);
                  if (isSaved) {
                    void unsaveMutation.mutate();
                  } else {
                    void saveMutation.mutate();
                  }
                }}
                disabled={saveSubmitting || saveMutation.isPending || unsaveMutation.isPending}
              />
            </View>
            {applyError ? (
              <StatusBanner tone="error" title="Application failed" description={applyError} />
            ) : null}
          </View>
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
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  companyMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  divider: {
    color: colors.colorTextTertiary,
  },
  typeBadge: {
    alignSelf: 'flex-start',
  },
  metaSection: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    marginBottom: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metaItem: {
    flex: 1,
    minWidth: 100,
  },
  metaLabel: {
    marginBottom: spacing.xs,
  },
  compRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  requirementsSection: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  requirementList: {
    gap: spacing.sm,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  kindBadge: {
    minHeight: 24,
    minWidth: 60,
    alignItems: 'center',
  },
  requirementText: {
    flex: 1,
  },
  descriptionSection: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  actionSection: {
    marginTop: spacing.lg,
    marginBottom: spacing.xxl,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.colorSuccessSubtle,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.colorSuccess,
  },
  applyForm: {
    gap: spacing.sm,
  },
  coverLetterFieldWrapper: {
    minHeight: 120,
  },
  applyFormActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
