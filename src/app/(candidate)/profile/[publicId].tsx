/**
 * Public user profile screen - Instagram-style public profile experience.
 *
 * Shows another user's public profile information and public posts.
 * Keyed by the author's immutable public_id.
 *
 * Coexists with the personal `/profile` route which shows the authenticated
 * user's aggregate via `GET /profile`.
 *
 * Privacy: Only fields the backend permits for the viewer are rendered.
 * Email and phone are shown only when `show_email` / `show_phone` are true
 * on the owner's privacy row. Private posts are never fetched here.
 */

import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScrollView, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';

import { fetchPublicProfile } from '@/api/users';
import { sendConnectionRequest } from '@/api/connections';
import { queryKeys } from '@/api/queryKeys';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackButton } from '@/components/ui/BackButton';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { useAuth } from '@/auth/AuthContext';
import { colors, radius, spacing } from '@/theme/tokens';
import type { PublicProfile } from '@/types/onboarding';

export default function PublicProfileScreen() {
  const { publicId } = useLocalSearchParams<{ publicId: string }>();
  const insets = useSafeAreaInsets();
  const { principal } = useAuth();

  const targetPublicId = publicId ?? principal?.public_id ?? null;

  const profileQuery = useQuery<PublicProfile>({
    queryKey: queryKeys.publicProfile(targetPublicId ?? ''),
    queryFn: () => {
      if (!targetPublicId) return Promise.reject(new Error('No publicId provided'));
      return fetchPublicProfile(targetPublicId);
    },
    enabled: !!targetPublicId,
    retry: false,
  });

  const profile = profileQuery.data;
  const profileError = profileQuery.error instanceof Error ? profileQuery.error.message : null;

  const isOwner = profile?.is_owner ?? false;
  const name = profile?.name ?? 'Unknown';
  const username = profile?.username ?? null;
  const avatarUrl = profile?.avatar_url ?? null;
  const designation = profile?.designation ?? null;
  const headline = profile?.headline ?? null;
  const summary = profile?.summary ?? null;
  const location = profile?.location ?? null;
  const role = profile?.role ?? '';
  const skillCount = typeof profile?.skill_count === 'number' ? profile.skill_count : null;
  const internalUserId = profile?.user_id ?? '';

  const handleConnect = useCallback(async () => {
    if (!internalUserId) return;
    try {
      await sendConnectionRequest(internalUserId);
    } catch {
      // Error shown by server via persistent banner if needed
    }
  }, [internalUserId]);

  const handleShare = useCallback(() => {
    const url = `https://mahajob.com/@${username ?? targetPublicId}`;
    void WebBrowser.openBrowserAsync(url);
  }, [username, targetPublicId]);

  if (profileQuery.isError) {
    return (
      <View style={styles.errorContainer}>
        <StatusBanner
          title="Profile not found"
          description={profileError ?? 'The requested profile could not be loaded.'}
        />
        <Button label="Try Again" onPress={() => void profileQuery.refetch()} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.loadingContainer}>
        <Skeleton width={120} height={120} style={styles.skeletonAvatar} radius={radius.full} />
        <Skeleton width={100} height={30} style={styles.skeletonName} />
        <Skeleton width={200} height={20} style={styles.skeletonText} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        paddingBottom: insets.bottom + spacing.xxl,
        paddingTop: insets.top,
      }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.page}>
        <BackButton />

        <View style={styles.headerContainer}>
          <View style={styles.avatarWrapper}>
            <Avatar name={name} src={avatarUrl} size={96} style={styles.avatar} />
          </View>

          <View style={styles.profileInfo}>
            <View style={styles.nameLine}>
              <AppText variant="h3" weight="semibold">{name}</AppText>
              {designation && (
                <AppText variant="small" tone="secondary">{designation}</AppText>
              )}
            </View>

            {headline && (
              <AppText variant="body" tone="secondary" numberOfLines={2}>
                {headline}
              </AppText>
            )}

            {summary && (
              <AppText variant="body" tone="tertiary" numberOfLines={3}>
                {summary}
              </AppText>
            )}

            {location && (
              <View style={styles.locationRow}>
                <AppText variant="caption" tone="tertiary">{location}</AppText>
              </View>
            )}

            {role && (
              <AppText variant="caption" tone="tertiary">{role}</AppText>
            )}
          </View>
        </View>

        <View style={styles.statsContainer}>
          {skillCount !== null && (
            <View style={styles.statItem}>
              <AppText variant="small" weight="semibold" style={styles.statNumber}>
                {skillCount}
              </AppText>
              <AppText variant="caption" tone="tertiary">Skills</AppText>
            </View>
          )}
          <View style={styles.statItem}>
            <AppText variant="small" weight="semibold" style={styles.statNumber}>
              Public
            </AppText>
            <AppText variant="caption" tone="tertiary">Profile</AppText>
          </View>
        </View>

        <View style={styles.actionButtons}>
          {!isOwner && (
            <Button label="Connect" variant="primary" onPress={handleConnect} fullWidth />
          )}
          <Button label="Share Profile" variant="secondary" onPress={handleShare} fullWidth />
        </View>

        <View style={styles.container}>
          <AppText variant="small" weight="semibold" style={styles.sectionTitle}>
            Public Posts
          </AppText>
          <View style={styles.emptyState}>
            <Skeleton width={80} height={80} radius={radius.full} />
            <AppText variant="caption" tone="tertiary" style={styles.emptyText}>
              Public posts for other users will be available when the backend supports
              fetching a user&apos;s published posts.
            </AppText>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: colors.colorBgPage,
  },
  headerContainer: {
    padding: spacing.md,
    backgroundColor: colors.colorBgSurface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.colorBorder,
  },
  avatarWrapper: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
    backgroundColor: colors.colorBgMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    overflow: 'hidden',
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
  },
  profileInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  nameLine: {
    flexDirection: 'column',
    gap: spacing.xs,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: spacing.md,
    backgroundColor: colors.colorBgSurface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.colorBorder,
  },
  statItem: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.colorTextPrimary,
  },
  actionButtons: {
    padding: spacing.md,
    backgroundColor: colors.colorBgSurface,
    gap: spacing.sm,
  },
  container: {
    padding: spacing.md,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.colorTextPrimary,
    marginBottom: spacing.md,
  },
  emptyState: {
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.colorBgSurface,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.colorBgSurface,
  },
  skeletonAvatar: {
    width: 120,
    height: 120,
    backgroundColor: colors.colorBgMuted,
    borderRadius: radius.full,
  },
  skeletonName: {
    width: 100,
    height: 30,
    backgroundColor: colors.colorBgMuted,
    marginVertical: spacing.sm,
  },
  skeletonText: {
    width: 200,
    height: 20,
    backgroundColor: colors.colorBgMuted,
    marginVertical: spacing.xs,
  },
  skeleton: {
    backgroundColor: colors.colorBgMuted,
  },
});