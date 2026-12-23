/**
 * JobCard — one opportunity in the discovery feed.
 *
 * Shows title, company, location, work mode, type badge, compensation range
 * when present, and an explainable match score. Only real server data is
 * rendered — nothing is invented.
 */

import { View, StyleSheet } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors, spacing } from '@/theme/tokens';
import type { Opportunity } from '@/types/opportunity';

export interface JobCardProps {
  opportunity: Opportunity;
  matchScore?: number | null;
  onPress: (opportunityId: string) => void;
}

export function JobCard({ opportunity, matchScore = null, onPress }: JobCardProps) {
  const compRange =
    opportunity.comp_min != null && opportunity.comp_max != null
      ? `${opportunity.comp_min.toLocaleString()}–${opportunity.comp_max.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`
      : opportunity.comp_min != null
      ? `From ${opportunity.comp_min.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`
      : opportunity.comp_max != null
      ? `Up to ${opportunity.comp_max.toLocaleString()} ${opportunity.comp_currency ?? ''} ${opportunity.comp_period ?? ''}`
      : null;

  const topSkill = opportunity.requirements[0]?.skill_name ?? null;

  return (
    <Card
      onPress={() => onPress(opportunity.id)}
      accessibilityLabel={`Job: ${opportunity.title} at ${opportunity.company.name}`}
      accessibilityHint="Opens job details"
      testID={`job-card-${opportunity.id}`}
    >
      <View style={styles.headerRow}>
        <Avatar
          name={opportunity.company.name}
          src={opportunity.company.logo_url ?? null}
          size={40}
        />
        <View style={styles.headerText}>
          <AppText variant="h3" weight="semibold" numberOfLines={1}>
            {opportunity.title}
          </AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>
            {opportunity.company.name}
          </AppText>
        </View>
        {matchScore != null ? (
          <View style={styles.matchBadge}>
            <AppText variant="caption" weight="semibold" tone="primary">
              {Math.round(matchScore)}% match
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        <Badge tone="neutral">
          {opportunity.opportunity_type.charAt(0).toUpperCase() +
            opportunity.opportunity_type.slice(1)}
        </Badge>
        <Badge tone="neutral">
          {opportunity.work_mode
            ? opportunity.work_mode.charAt(0).toUpperCase() +
              opportunity.work_mode.slice(1)
            : '—'}
        </Badge>
        {opportunity.location ? (
          <Badge tone="neutral">{opportunity.location}</Badge>
        ) : null}
      </View>

      {compRange ? (
        <View style={styles.compRow}>
          <AppIcon name={{ ios: 'tag', android: 'tag' }} size={14} color={colors.colorTextTertiary} />
          <AppText variant="caption" tone="secondary">
            {compRange}
          </AppText>
        </View>
      ) : null}

      {topSkill ? (
        <View style={styles.skillRow}>
          <AppIcon name={{ ios: 'checkmark', android: 'checkmark' }} size={12} color={colors.colorTextTertiary} />
          <AppText variant="caption" tone="secondary">
            {topSkill}
          </AppText>
        </View>
      ) : null}

      <AppText variant="body" tone="secondary" numberOfLines={2} style={styles.description}>
        {opportunity.description ?? opportunity.requirements_text ?? ''}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  headerText: {
    flex: 1,
  },
  matchBadge: {
    alignItems: 'flex-end',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  compRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  skillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  description: {
    marginBottom: 0,
  },
});