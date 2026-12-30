/**
 * Public profile header — cover band, avatar, identity, and primary actions.
 *
 * A presentational shell: the screen decides which actions to offer (connect,
 * message, edit, share) and passes them in. Nothing here calls an API.
 *
 * Honest absences, deliberate:
 *  - **No cover upload.** `PublicProfile` carries no cover URL and no endpoint
 *    writes one, so the cover is a token-blue band.
 *  - **No verification badge.** `verified` is hard-coded `false` server-side;
 *    a badge here could only be decorative.
 */

import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';

import { absoluteMediaUri, authenticatedImageSource } from '@/api/media';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/theme/tokens';
import type { PublicProfile } from '@/types/onboarding';

export interface PublicProfileHeaderProps {
  profile: PublicProfile;
  isOwner: boolean;
  primaryActionLabel: string | null;
  primaryActionBusy: boolean;
  onPrimaryAction: (() => void) | null;
  /**
   * An optional second viewer action, shown under the primary one. It exists for
   * exactly one case: an **incoming** request, where the primary action is Accept
   * and the counterpart is Decline. A screen that only needs one action leaves
   * these unset and the layout is unchanged.
   */
  secondaryActionLabel?: string | null;
  onSecondaryAction?: (() => void) | null;
  onMessage: (() => void) | null;
  onShare: () => void;
  onEdit: (() => void) | null;
  onMore: () => void;
}

const COVER_HEIGHT = 120;
const AVATAR_SIZE = 96;

export function PublicProfileHeader({
  profile,
  isOwner,
  primaryActionLabel,
  primaryActionBusy,
  onPrimaryAction,
  secondaryActionLabel = null,
  onSecondaryAction = null,
  onMessage,
  onShare,
  onEdit,
  onMore,
}: PublicProfileHeaderProps) {
  const { name, headline, designation, summary, location } = profile;

  const metaLines = [
    [designation, institution(profile)].filter(Boolean).join(' — '),
    [location].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <View style={styles.root}>
      <View style={styles.cover}>
        {profile.cover_url ? (
          <Image
            source={authenticatedImageSource(absoluteMediaUri(profile.cover_url))}
            style={styles.coverImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            accessibilityLabel="Cover image"
          />
        ) : (
          <AppText style={styles.coverLabel}>MahaJob</AppText>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.avatarBlock}>
          <Avatar name={name} src={profile.avatar_url} size={AVATAR_SIZE} />
        </View>

        <View style={styles.identity}>
          <View style={styles.nameRow}>
            <AppText variant="h1" weight="semibold" accessibilityRole="header">
              {name}
            </AppText>
            {designation && (
              <AppText variant="small" tone="secondary" style={styles.designation}>
                {designation}
              </AppText>
            )}
          </View>

          {headline ? (
            <AppText variant="body" tone="secondary" style={styles.headline}>
              {headline}
            </AppText>
          ) : null}

          {metaLines.map((line, index) => (
            <AppText key={index} variant="small" tone="secondary" style={styles.metaLine}>
              {line}
            </AppText>
          ))}

          {summary ? (
            <AppText variant="body" tone="secondary" style={styles.summary} numberOfLines={3}>
              {summary}
            </AppText>
          ) : null}
        </View>

        <View style={styles.actions}>
          {isOwner ? (
            <View style={styles.ownerActions}>
              {onEdit ? (
                <Button
                  label="Edit profile"
                  variant="secondary"
                  fullWidth
                  onPress={onEdit}
                  accessibilityHint="Opens the profile editor."
                />
              ) : null}
              <Button
                label="Share profile"
                variant="ghost"
                fullWidth
                onPress={onShare}
                accessibilityHint="Opens the system share sheet."
              />
            </View>
          ) : (
            <View style={styles.viewerActions}>
              {primaryActionLabel && onPrimaryAction ? (
                <Button
                  label={primaryActionLabel}
                  variant="primary"
                  fullWidth
                  loading={primaryActionBusy}
                  disabled={primaryActionBusy}
                  onPress={onPrimaryAction}
                  accessibilityHint={`${primaryActionLabel} this person`}
                />
              ) : null}
              {secondaryActionLabel && onSecondaryAction ? (
                <Button
                  label={secondaryActionLabel}
                  variant="ghost"
                  fullWidth
                  // Disabled while the primary action is in flight too, so the two
                  // cannot both fire against the same request.
                  disabled={primaryActionBusy}
                  onPress={onSecondaryAction}
                  accessibilityHint={`${secondaryActionLabel} this request`}
                />
              ) : null}
              {onMessage ? (
                <Button
                  label="Message"
                  variant="secondary"
                  fullWidth
                  onPress={onMessage}
                  accessibilityHint="Opens a conversation with this person."
                />
              ) : null}
              <Button
                label="Share profile"
                variant="ghost"
                fullWidth
                onPress={onShare}
                accessibilityHint="Opens the system share sheet."
              />
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More actions"
            accessibilityHint="Opens a menu with additional options."
            hitSlop={8}
            onPress={onMore}
            style={styles.moreButton}>
            <AppIcon name={{ ios: 'ellipsis', android: 'more_horiz' }} size={20} color={colors.colorTextSecondary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function institution(profile: PublicProfile): string | null {
  return profile.role === 'employer' || profile.role === 'college' ? profile.designation ?? null : null;
}

const styles = {
  root: {
    backgroundColor: colors.colorBgPage,
  } as const,
  cover: {
    height: COVER_HEIGHT,
    backgroundColor: colors.colorPrimary,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    justifyContent: 'center',
    alignItems: 'center',
  } as const,
  coverImage: {
    height: COVER_HEIGHT,
    width: '100%',
  } as const,
  coverLabel: {
    color: colors.colorTextOnPrimary,
    fontWeight: '600' as const,
    fontSize: 18,
  } as const,
  body: {
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.pagePadding,
  } as const,
  avatarBlock: {
    position: 'relative',
    top: -AVATAR_SIZE / 2,
    alignSelf: 'center',
    marginBottom: -AVATAR_SIZE / 4,
  } as const,
  identity: {
    flex: 1,
    marginBottom: spacing.md,
  } as const,
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  } as const,
  designation: {
    color: colors.colorPrimary,
    fontWeight: '600' as const,
  } as const,
  headline: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  } as const,
  metaLine: {
    marginTop: spacing.xs / 2,
  } as const,
  summary: {
    marginTop: spacing.sm,
  } as const,
  actions: {
    gap: spacing.sm,
  } as const,
  ownerActions: {
    gap: spacing.sm,
  } as const,
  viewerActions: {
    gap: spacing.sm,
  } as const,
  moreButton: {
    padding: spacing.sm,
  } as const,
};
