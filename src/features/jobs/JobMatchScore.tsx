/**
 * JobMatchScore — explainable skill-match display for one opportunity.
 *
 * Compares the candidate's own skills (from `GET /profile`) against the
 * opportunity's `requirements[]` and shows which requirements are met and
 * which are missing. No invented percentages — the match score is simply the
 * ratio of required skills the candidate has to total required skills.
 */

import { View, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/theme/tokens';
import type { CandidateSkillRead } from '@/types/profile';
import type { OpportunityRequirement } from '@/types/opportunity';

export interface JobMatchScoreProps {
  candidateSkills: readonly CandidateSkillRead[];
  opportunityRequirements: readonly OpportunityRequirement[];
}

export interface MatchResult {
  matched: readonly OpportunityRequirement[];
  missing: readonly OpportunityRequirement[];
  score: number | null;
}

export function computeMatch(
  candidateSkills: readonly CandidateSkillRead[],
  opportunityRequirements: readonly OpportunityRequirement[],
): MatchResult {
  const candidateSkillIds = new Set(
    candidateSkills.map((s) => s.skill_id),
  );

  const required = opportunityRequirements.filter(
    (r) => r.kind === 'required',
  );
  const matched = required.filter((r) => candidateSkillIds.has(r.skill_id));
  const missing = required.filter((r) => !candidateSkillIds.has(r.skill_id));

  const score = required.length > 0 ? matched.length / required.length : null;

  return { matched, missing, score };
}

export function JobMatchScore({
  candidateSkills,
  opportunityRequirements,
}: JobMatchScoreProps) {
  const { matched, missing, score } = computeMatch(
    candidateSkills,
    opportunityRequirements,
  );

  if (score === null) {
    return null;
  }

  return (
    <View style={styles.container}>
      <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.label}>
        Skill match
      </AppText>
      <View style={styles.scoreRow}>
        <AppText variant="h2" weight="bold" tone="primary" style={styles.score}>
          {Math.round(score * 100)}%
        </AppText>
        <View style={styles.breakdown}>
          {matched.length > 0 && (
            <View style={styles.breakdownItem}>
              <AppText variant="caption" tone="success" weight="semibold">
                {matched.length} match
              </AppText>
              <AppText variant="caption" tone="success">
                {matched.map((r) => r.skill_name).join(', ')}
              </AppText>
            </View>
          )}
          {missing.length > 0 && (
            <View style={styles.breakdownItem}>
              <AppText variant="caption" tone="danger" weight="semibold">
                {missing.length} missing
              </AppText>
              <AppText variant="caption" tone="danger">
                {missing.map((r) => r.skill_name).join(', ')}
              </AppText>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    padding: spacing.cardPadding,
    marginBottom: spacing.md,
  },
  label: {
    marginBottom: spacing.sm,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  score: {
    minWidth: 56,
    textAlign: 'center',
  },
  breakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  breakdownItem: {
    flex: 1,
    minWidth: 120,
  },
});