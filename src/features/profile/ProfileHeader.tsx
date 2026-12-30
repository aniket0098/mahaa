/**
 * Profile header — cover band, the avatar with its edit control, and identity.
 *
 * **The avatar and the pencil are one control with two hit areas.** Both call
 * `changePhoto` from `useProfilePhotoChange` so the app has exactly one
 * pick → upload → reconcile sequence and no second way for a photo to be saved.
 *
 * **A failed replacement never blanks the photo.** The stored `avatar_url` is
 * untouched until `PUT /users/me/photo` answers, and the failure is reported in
 * a persistent banner, so a rejected file leaves the current picture alone.
 *
 * **The cover is a real image when the account has one.** `cover` is the stored
 * cover read model from `GET /profile/cover`. When null the header renders the
 * token-blue band (the honest default); when present it renders the cover through
 * the same authenticated media path as every other profile photo. The owner can
 * change or remove it via `onChangeCover`/`onRemoveCover`.
 *
 * Honest absences, deliberate:
 *  - **No verification badge.** The API's `verified` signal is hard-coded false
 *    server-side, so a badge could only be decorative.
 *  - **No Connect/Follow button.** There is no connection or follower domain.
 */

import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image } from 'expo-image';

import { absoluteMediaUri, authenticatedImageSource } from '@/api/media';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { AVATAR_SIZE, styles } from '@/features/profile/profileStyles';
import { useProfilePhotoChange } from '@/features/profile/useProfilePhotoChange';
import type { HeaderMeta } from '@/features/profile/profileModel';
import { colors, layout } from '@/theme/tokens';
import type { CoverImageRead, IdentityRead } from '@/types/profile';

const PENCIL_ICON = { ios: 'pencil', android: 'edit' } as const;
const CHANGE_PHOTO_LABEL = 'Change profile photo';

export interface ProfileHeaderProps {
  identity: IdentityRead;
  meta: HeaderMeta;
  onEdit: () => void;
  onShare: () => void;
  /** The stored cover, when the account has uploaded one. */
  cover?: CoverImageRead | null;
  /** Open the cover picker (owner only). */
  onChangeCover?: () => void;
  /** Remove the cover pointer (owner only). */
  onRemoveCover?: () => void;
}

export function ProfileHeader({
  identity,
  meta,
  onEdit,
  onShare,
  cover = null,
  onChangeCover,
  onRemoveCover,
}: ProfileHeaderProps) {
  const photo = useProfilePhotoChange();
  const changePhoto = () => void photo.changePhoto('library');

  const lines = [
    [meta.course, meta.institution].filter(Boolean).join(' — '),
    [meta.graduation, meta.location].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <View>
      <View style={styles.cover} accessibilityRole="image" accessibilityLabel="Profile cover">
        {cover?.served_at ? (
          <Image
            source={authenticatedImageSource(absoluteMediaUri(cover.served_at))}
            style={styles.coverImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            accessibilityLabel="Your cover image"
          />
        ) : (
          <>
            <View style={[styles.coverBand, styles.coverBandSecond]} />
            <View style={styles.coverBand} />
            <AppText style={styles.coverLabel}>MahaJob</AppText>
          </>
        )}
      </View>

      <View style={[styles.padded, styles.headerBlock]}>
        <View style={styles.avatarBlock}>
          {/* The circle is the primary control; the pencil, declared second,
              sits above it and wins the overlap touch. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={CHANGE_PHOTO_LABEL}
            accessibilityHint="Opens your photo library to choose a picture."
            accessibilityState={{ busy: photo.isUploading, disabled: photo.isBusy }}
            disabled={photo.isBusy}
            onPress={changePhoto}
            style={({ pressed }) => [styles.avatarRing, pressed ? styles.pressed : null]}>
            <Avatar name={identity.name} src={identity.avatar_url} size={AVATAR_SIZE} />
            {photo.isBusy ? (
              <View
                style={styles.avatarBusy}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants">
                <ActivityIndicator color={colors.colorTextOnPrimary} />
              </View>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={CHANGE_PHOTO_LABEL}
            accessibilityHint="Opens your photo library to choose a picture."
            accessibilityState={{ busy: photo.isUploading, disabled: photo.isBusy }}
            disabled={photo.isBusy}
            hitSlop={layout.hitSlop}
            onPress={changePhoto}
            style={({ pressed }) => [styles.avatarEdit, pressed ? styles.pressed : null]}>
            <AppIcon name={PENCIL_ICON} size={16} color={colors.colorPrimary} />
          </Pressable>
        </View>

        <View style={styles.nameRow}>
          <AppText variant="h1" accessibilityRole="header">
            {identity.name}
          </AppText>
        </View>

        {identity.headline ? (
          <AppText variant="body" tone="secondary">
            {identity.headline}
          </AppText>
        ) : null}

        {lines.map((line) => (
          <AppText key={line} style={styles.metaLine}>
            {line}
          </AppText>
        ))}

        {photo.problem ? (
          <StatusBanner
            title="Could not change your profile photo"
            description={photo.problem}
            onRetry={changePhoto}
          />
        ) : null}

        <View style={styles.actionsRow}>
          <Button label="Edit Profile" onPress={onEdit} accessibilityHint="Opens the profile editor." />
          <Button label="Share Profile" variant="secondary" onPress={onShare} />
          {onChangeCover ? (
            <Button
              label={cover?.served_at ? 'Change Cover' : 'Add Cover'}
              variant="ghost"
              onPress={onChangeCover}
              accessibilityHint="Uploads or replaces your cover image."
            />
          ) : null}
          {onRemoveCover ? (
            <Button
              label="Remove Cover"
              variant="ghost"
              onPress={onRemoveCover}
              accessibilityHint="Removes your cover image."
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}
