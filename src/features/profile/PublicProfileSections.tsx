/**
 * Public profile sections — presentational wrappers for About, Education,
 * Experience, Skills, Projects, Certifications, Achievements, Links.
 *
 * Each section renders real data from the privacy-filtered `PublicProfile`
 * response, with loading / empty / error handling. A section the owner
 * withheld (field absent from the response) is not rendered at all — never an
 * empty card just to fill space.
 */

import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { colors, spacing } from '@/theme/tokens';

export interface PublicProfileSectionProps {
  title: string;
  items: readonly unknown[] | null;
  privacyRestricted?: boolean;
  error: string | null;
  renderItem: (item: unknown, index: number) => React.ReactNode;
  emptyMessage: string;
}

export function PublicProfileSection({
  title,
  items,
  privacyRestricted = false,
  error,
  renderItem,
  emptyMessage,
}: PublicProfileSectionProps) {
  if (error) {
    return (
      <Card style={styles.card}>
        <SectionHeader title={title} />
        <StatusBanner title="Could not load this section" description={error} />
      </Card>
    );
  }

  const visibleItems = items ?? [];
  if (visibleItems.length === 0) {
    if (privacyRestricted) {
      return (
        <Card style={styles.card}>
          <SectionHeader title={title} />
          <View style={styles.empty}>
            <AppText variant="body" tone="secondary">
              This section is private.
            </AppText>
          </View>
        </Card>
      );
    }
    return (
      <Card style={styles.card}>
        <SectionHeader title={title} />
        <View style={styles.empty}>
          <AppText variant="body" tone="secondary">
            {emptyMessage}
          </AppText>
        </View>
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <SectionHeader title={title} />
      <View style={styles.list}>
        {visibleItems.map((item, index) => (
          <View key={String(index)} style={styles.item}>
            {renderItem(item, index)}
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = {
  card: {
    marginBottom: spacing.md,
  } as const,
  list: {
    gap: spacing.sm,
  } as const,
  item: {
    borderBottomWidth: 1,
    borderBottomColor: colors.colorBorder,
    paddingVertical: spacing.sm,
  } as const,
  empty: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  } as const,
  detailItem: {
    borderBottomWidth: 1,
    borderBottomColor: colors.colorBorder,
    paddingVertical: spacing.sm,
  } as const,
  skillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.colorBorder,
    paddingVertical: spacing.sm,
  } as const,
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.colorBorder,
    paddingVertical: spacing.sm,
  } as const,
  note: {
    marginTop: spacing.xs / 2,
  } as const,
};

/** About section — renders the owner's biography. */
export interface AboutSectionProps {
  summary: string | null | undefined;
  error: string | null;
}

export function AboutSection({ summary, error }: AboutSectionProps) {
  if (error) {
    return (
      <Card style={styles.card}>
        <SectionHeader title="About" />
        <StatusBanner title="Could not load this section" description={error} />
      </Card>
    );
  }
  if (!summary) {
    return (
      <Card style={styles.card}>
        <SectionHeader title="About" />
        <View style={styles.empty}>
          <AppText variant="body" tone="secondary">
            No biography yet.
          </AppText>
        </View>
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <SectionHeader title="About" />
      <View style={styles.detailItem}>
        <AppText variant="body" tone="secondary">
          {summary}
        </AppText>
      </View>
    </Card>
  );
}

/** Education item shape. */
export interface EducationItem {
  institution: string;
  degree?: string | null;
  field_of_study?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  current?: boolean;
  description?: string | null;
}

/** Education section. */
export function EducationSection({
  items,
  error,
}: {
  items: readonly EducationItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Education"
      items={items}
      error={error}
      emptyMessage="No education records yet."
      renderItem={(item) => {
        const e = item as EducationItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {e.institution}
            </AppText>
            <AppText variant="small" tone="secondary">
              {[e.degree, e.field_of_study].filter(Boolean).join(' · ') || 'No degree recorded'}
            </AppText>
            <AppText variant="caption" tone="tertiary">
              {e.start_date || '—'}{e.current ? ' · Present' : ` – ${e.end_date || '—'}`}
            </AppText>
            {e.description ? (
              <AppText variant="caption" tone="secondary" style={styles.note}>
                {e.description}
              </AppText>
            ) : null}
          </View>
        );
      }}
    />
  );
}

/** Experience item shape. */
export interface ExperienceItem {
  title: string;
  company_name: string;
  location?: string | null;
  work_mode?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  current?: boolean;
  description?: string | null;
}

/** Experience section. */
export function ExperienceSection({
  items,
  error,
}: {
  items: readonly ExperienceItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Experience"
      items={items}
      error={error}
      emptyMessage="No work experience yet."
      renderItem={(item) => {
        const e = item as ExperienceItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {e.title}
            </AppText>
            <AppText variant="small" tone="secondary">
              {e.company_name}
            </AppText>
            <AppText variant="caption" tone="tertiary">
              {[e.location, e.work_mode].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="caption" tone="tertiary">
              {e.start_date || '—'}{e.current ? ' · Present' : ` – ${e.end_date || '—'}`}
            </AppText>
            {e.description ? (
              <AppText variant="caption" tone="secondary" style={styles.note}>
                {e.description}
              </AppText>
            ) : null}
          </View>
        );
      }}
    />
  );
}

/** Skill item shape. */
export interface SkillItem {
  name: string;
  level?: string | null;
  years?: number | null;
}

/** Skills section. */
export function SkillsSection({
  items,
  error,
}: {
  items: readonly SkillItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Skills"
      items={items}
      error={error}
      emptyMessage="No skills added yet."
      renderItem={(item) => {
        const s = item as SkillItem;
        return (
          <View style={styles.skillRow}>
            <AppText variant="body" weight="semibold">
              {s.name}
            </AppText>
            {(s.level || s.years != null) && (
              <AppText variant="caption" tone="secondary">
                {[s.level, s.years != null ? `${s.years} yrs` : null].filter(Boolean).join(' · ')}
              </AppText>
            )}
          </View>
        );
      }}
    />
  );
}

/** Project item shape. */
export interface ProjectItem {
  title: string;
  description?: string | null;
  role?: string | null;
}

/** Projects section. */
export function ProjectsSection({
  items,
  error,
}: {
  items: readonly ProjectItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Projects"
      items={items}
      error={error}
      emptyMessage="No projects yet."
      renderItem={(item) => {
        const p = item as ProjectItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {p.title}
            </AppText>
            {p.role && (
              <AppText variant="small" tone="secondary">
                {p.role}
              </AppText>
            )}
            <AppText variant="caption" tone="tertiary">
              {p.description || ''}
            </AppText>
          </View>
        );
      }}
    />
  );
}

/** Certification item shape. */
export interface CertificationItem {
  title: string;
  issuer?: string | null;
  issued_on?: string | null;
  credential_id?: string | null;
  verification_url?: string | null;
}

/** Certifications section. */
export function CertificationsSection({
  items,
  error,
}: {
  items: readonly CertificationItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Certifications"
      items={items}
      error={error}
      emptyMessage="No certifications yet."
      renderItem={(item) => {
        const c = item as CertificationItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {c.title}
            </AppText>
            {c.issuer && (
              <AppText variant="small" tone="secondary">
                {c.issuer}
              </AppText>
            )}
            <AppText variant="caption" tone="tertiary">
              {c.issued_on || ''}
            </AppText>
          </View>
        );
      }}
    />
  );
}

/** Achievement item shape. */
export interface AchievementItem {
  title: string;
  category?: string | null;
  achieved_on?: string | null;
  description?: string | null;
}

/** Achievements section. */
export function AchievementsSection({
  items,
  error,
}: {
  items: readonly AchievementItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Achievements"
      items={items}
      error={error}
      emptyMessage="No achievements yet."
      renderItem={(item) => {
        const a = item as AchievementItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {a.title}
            </AppText>
            {a.category && (
              <AppText variant="small" tone="secondary">
                {a.category}
              </AppText>
            )}
            <AppText variant="caption" tone="tertiary">
              {a.achieved_on || ''}
            </AppText>
          </View>
        );
      }}
    />
  );
}

/** Link item shape. */
export interface LinkItem {
  kind: string;
  label: string;
  url: string;
}

/** Links section. */
export function LinksSection({
  items,
  error,
}: {
  items: readonly LinkItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Links"
      items={items}
      error={error}
      emptyMessage="No external links yet."
      renderItem={(item) => {
        const l = item as LinkItem;
        return (
          <View style={styles.linkRow}>
            <AppText variant="body" weight="semibold">
              {l.label}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {l.url}
            </AppText>
          </View>
        );
      }}
    />
  );
}

/** Award item shape. */
export interface PublicAwardItem {
  title: string;
  issuing_organization?: string | null;
  award_date?: string | null;
  category?: string | null;
  verification_status?: string | null;
  verified_by?: string | null;
}

/**
 * Awards section.
 *
 * A badge is rendered only for a server-granted `verified` status. A `pending`
 * or `unverified` award shows no badge at all — an unverified award is never
 * presented as verified.
 */
export function AwardsSection({
  items,
  error,
}: {
  items: readonly PublicAwardItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Awards"
      items={items}
      error={error}
      emptyMessage="No awards yet."
      renderItem={(item) => {
        const a = item as PublicAwardItem;
        return (
          <View style={styles.detailItem}>
            <AppText variant="body" weight="semibold">
              {a.title}
            </AppText>
            {a.issuing_organization && (
              <AppText variant="small" tone="secondary">
                {a.issuing_organization}
              </AppText>
            )}
            {a.award_date ? (
              <AppText variant="caption" tone="tertiary">
                {a.award_date}
              </AppText>
            ) : null}
            {a.verification_status === 'verified' ? (
              <AppText variant="caption" tone="tertiary">
                Verified{a.verified_by ? ` by ${a.verified_by}` : ''}
              </AppText>
            ) : null}
          </View>
        );
      }}
    />
  );
}

/** Language item shape. */
export interface PublicLanguageItem {
  language: string;
  proficiency?: string | null;
  is_native?: boolean;
}

/** Languages section. */
export function LanguagesSection({
  items,
  error,
}: {
  items: readonly PublicLanguageItem[] | null;
  error: string | null;
}) {
  return (
    <PublicProfileSection
      title="Languages"
      items={items}
      error={error}
      emptyMessage="No languages yet."
      renderItem={(item) => {
        const l = item as PublicLanguageItem;
        return (
          <View style={styles.skillRow}>
            <AppText variant="body" weight="semibold">
              {l.language}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {[titleCase(l.proficiency), l.is_native ? 'Native' : null]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        );
      }}
    />
  );
}

/** `professional_working` -> `Professional working`. */
function titleCase(value: string | null | undefined): string {
  if (!value) return '';
  const spaced = value.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
