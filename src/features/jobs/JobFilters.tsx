/**
 * JobFilters — search and filter chips for the jobs discovery feed.
 *
 * Emits filter changes so the parent can re-fetch `GET /opportunities` with
 * the new parameters. Only real backend-supported filters are offered:
 * type (job/internship/apprenticeship/project_gig), work_mode, and text search.
 */

import { useCallback, useState } from 'react';
import { Pressable, TextInput, View, StyleSheet } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import type { OpportunityType, WorkMode } from '@/types/opportunity';

export interface JobFiltersProps {
  type?: OpportunityType;
  workMode?: WorkMode;
  query?: string;
  onChange: (params: {
    type?: OpportunityType;
    workMode?: WorkMode;
    query?: string;
  }) => void;
}

const TYPE_LABELS: Record<OpportunityType, string> = {
  job: 'Job',
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  project_gig: 'Project Gig',
};

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'Onsite',
};

export function JobFilters({
  type,
  workMode,
  query,
  onChange,
}: JobFiltersProps) {
  const [searchQuery, setSearchQuery] = useState(query ?? '');

  const handleSearchChange = useCallback(
    (text: string) => {
      setSearchQuery(text);
      onChange({ type, workMode, query: text || undefined });
    },
    [type, workMode, onChange],
  );

  const handleTypePress = useCallback(
    (selected: OpportunityType) => {
      onChange({ type: selected, workMode, query: searchQuery || undefined });
    },
    [workMode, searchQuery, onChange],
  );

  const handleWorkModePress = useCallback(
    (selected: WorkMode) => {
      onChange({ type, workMode: selected, query: searchQuery || undefined });
    },
    [type, searchQuery, onChange],
  );

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <AppIcon name={{ ios: 'search', android: 'search' }} size={18} color={colors.colorTextTertiary} />
        <TextInput
          value={searchQuery}
          onChangeText={handleSearchChange}
          placeholder="Search jobs & internships"
          placeholderTextColor={colors.colorTextTertiary}
          style={styles.searchInput}
          returnKeyType="search"
        />
      </View>

      <View style={styles.filterSection}>
        <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
          Type
        </AppText>
        <View style={styles.chipRow}>
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => handleTypePress(value as OpportunityType)}
              style={[styles.chipContainer, type === value && styles.chipContainerActive]}
              hitSlop={8}
            >
              <Badge
                tone={type === value ? 'primary' : 'neutral'}
                style={[styles.chip, type === value && styles.chipActive]}
              >
                {label}
              </Badge>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.filterSection}>
        <AppText variant="caption" weight="semibold" tone="tertiary" style={styles.sectionLabel}>
          Work mode
        </AppText>
        <View style={styles.chipRow}>
          {Object.entries(WORK_MODE_LABELS).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => handleWorkModePress(value as WorkMode)}
              style={[styles.chipContainer, workMode === value && styles.chipContainerActive]}
              hitSlop={8}
            >
              <Badge
                tone={workMode === value ? 'primary' : 'neutral'}
                style={[styles.chip, workMode === value && styles.chipActive]}
              >
                {label}
              </Badge>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.colorBgMuted,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: colors.colorTextPrimary,
    fontSize: typography.fontSizeBody,
    lineHeight: typography.lineHeightBody,
    paddingVertical: spacing.sm,
  },
  filterSection: {
    gap: spacing.sm,
  },
  sectionLabel: {
    marginBottom: spacing.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
  },
  chipActive: {
    backgroundColor: colors.colorPrimary,
  },
  chipContainer: {
    minHeight: 36,
  },
  chipContainerActive: {
    backgroundColor: colors.colorPrimarySubtle,
    borderRadius: radius.full,
  },
});