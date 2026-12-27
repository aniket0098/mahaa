/**
 * Public person profile — `/user/[id]`.
 *
 * Reached from a Home people-search suggestion. It is **not** `/profile`: that
 * route always loads the signed-in caller's own aggregate (`GET /profile`) and
 * carries edit affordances, so reusing it here would show the wrong person and
 * the wrong controls. This screen instead reads the other account through the
 * privacy-filtered public endpoint `GET /users/{public_id}` (see
 * `api/users.ts`), keyed by the **immutable public id** the lookup returned —
 * never a display-name lookup, which would be ambiguous and unsafe.
 *
 * The response is deliberately sparse: fields the owner withheld are *absent*
 * rather than null, so nothing private (email, phone, hidden sections) can leak
 * here. Only public fields are rendered.
 *
 * The connection action is the **same** `usePersonConnection` hook and the same
 * `/connections` API a Home suggestion uses, so the two surfaces can never
 * disagree about one relationship. States are the server's own:
 *   Connect | Requested (cancel) | Respond (accept/decline) | Connected.
 *
 * The caller's own public id is checked, so opening your own link renders an
 * honest "This is you" instead of a self-Connect button.
 */

import { useCallback } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';

import { fetchPublicProfile } from '@/api/users';
import { listConnections } from '@/api/connections';
import { queryKeys } from '@/api/queryKeys';
import { BackButton } from '@/components/ui/BackButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { useAuth } from '@/auth/AuthContext';
import { colors, spacing } from '@/theme/tokens';
import type { PublicProfile } from '@/types/onboarding';
import { PublicProfileHeader } from '@/features/profile/PublicProfileHeader';
import {
  AboutSection,
  AchievementsSection,
  CertificationsSection,
  EducationSection,
  ExperienceSection,
  LinksSection,
  ProjectsSection,
  SkillsSection,
} from '@/features/profile/PublicProfileSections';
import { usePersonConnection } from '@/features/people/usePersonConnection';

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { principal } = useAuth();
  const selfPublicId = principal?.public_id ?? null;
  const publicId = typeof id === 'string' && id.length > 0 ? id : null;

  const profile = useQuery<PublicProfile>({
    queryKey: queryKeys.publicProfile(publicId ?? ''),
    queryFn: () => {
      if (!publicId) return Promise.reject(new Error('No publicId provided'));
      return fetchPublicProfile(publicId);
    },
    enabled: publicId !== null,
    retry: false,
  });

  // The caller's connection rows decide whether messaging is possible. Read at
  // the screen level so the message action and the connect action share one
  // server truth — a conversation can only be opened between two connected
  // people (`POST /conversations` 403s otherwise).
  const connections = useQuery({
    queryKey: queryKeys.connections(),
    queryFn: () => listConnections(),
    enabled: publicId !== null && publicId !== selfPublicId,
    retry: false,
  });

  const connection = usePersonConnection(publicId, selfPublicId);

  const connected =
    (connections.data ?? []).some(
      (row) => row.user?.public_id === publicId && row.status === 'accepted',
    );

  const handleShare = useCallback(() => {
    const target = profile.data;
    if (!target) return;
    const url = `https://mahajob.com/@${target.username ?? target.public_id}`;
    void WebBrowser.openBrowserAsync(url);
  }, [profile.data]);

  const data = profile.data;
  const isOwner = data?.is_owner ?? false;

  // A missing id is a broken link, not a loading state.
  if (!publicId) {
    return (
      <View style={styles.page}>
        <BackButton />
        <StatusBanner
          title="Profile not found"
          description="This link is missing a valid person. Go back and try again."
        />
      </View>
    );
  }

  if (profile.isError) {
    return (
      <View style={styles.page}>
        <BackButton />
        <StatusBanner
          title="Couldn't load this profile"
          description={profile.error instanceof Error ? profile.error.message : 'This person is unavailable.'}
          onRetry={() => void profile.refetch()}
        />
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.page}>
        <BackButton />
        <View style={styles.loading}>
          <Skeleton width={120} height={120} style={styles.skeletonAvatar} />
          <Skeleton width={100} height={30} style={styles.skeletonName} />
          <Skeleton width={200} height={20} style={styles.skeletonText} />
        </View>
      </View>
    );
  }

  const sections = (data as unknown as { sections?: Record<string, unknown[]> }).sections;

  return (
    <ScrollView
      contentContainerStyle={{
        paddingBottom: insets.bottom + spacing.xxl,
        paddingTop: insets.top,
      }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <BackButton />

        <PublicProfileHeader
          profile={data}
          isOwner={isOwner}
          primaryActionLabel={
            isOwner
              ? null
              : connection.kind === 'send'
                ? 'Connect'
                : connection.kind === 'cancel'
                  ? 'Withdraw request'
                  : connection.kind === 'respond'
                    ? 'Accept'
                    : connection.kind === 'none' && connection.state === 'connected'
                      ? 'Connected'
                      : null
          }
          primaryActionBusy={connection.isBusy}
          onPrimaryAction={
            isOwner
              ? null
              : (connection.send ?? connection.cancel ?? connection.accept ?? null)
          }
          onMessage={connected ? () => router.push('/conversations' as never) : null}
          onShare={handleShare}
          onEdit={isOwner ? () => router.push('/profile/edit' as never) : null}
          onMore={() => undefined}
        />

        <View style={styles.container}>
          <AboutSection summary={data.summary ?? null} error={null} />

          {sections?.education ? (
            <EducationSection items={sections.education as any} error={null} />
          ) : null}
          {sections?.experience ? (
            <ExperienceSection items={sections.experience as any} error={null} />
          ) : null}
          {sections?.skills ? (
            <SkillsSection items={sections.skills as any} error={null} />
          ) : null}
          {sections?.projects ? (
            <ProjectsSection items={sections.projects as any} error={null} />
          ) : null}
          {sections?.certifications ? (
            <CertificationsSection items={sections.certifications as any} error={null} />
          ) : null}
          {sections?.achievements ? (
            <AchievementsSection items={sections.achievements as any} error={null} />
          ) : null}
          {sections?.links ? (
            <LinksSection items={sections.links as any} error={null} />
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}



























const styles = {
  page: {
    backgroundColor: colors.colorBgPage,
  } as const,
  container: {
    paddingHorizontal: spacing.pagePadding,
  } as const,
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.colorBgSurface,
  } as const,
  skeletonAvatar: {
    width: 120,
    height: 120,
    backgroundColor: colors.colorBgMuted,
    borderRadius: 999,
  } as const,
  skeletonName: {
    width: 100,
    height: 30,
    backgroundColor: colors.colorBgMuted,
    marginVertical: spacing.sm,
  } as const,
  skeletonText: {
    width: 200,
    height: 20,
    backgroundColor: colors.colorBgMuted,
    marginVertical: spacing.xs,
  } as const,
};
