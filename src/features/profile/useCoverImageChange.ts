/**
 * `useCoverImageChange` — the one way this app changes a profile cover image.
 *
 * The cover is a decorative pointer on `/profile/cover`. Unlike the avatar it
 * has no identity meaning, but the same hygiene applies:
 *
 *   pick  →  upload  →  point the account at it  →  reconcile the cache  →  show it
 *
 * **Raw upload with real progress.** `uploadCoverImage` routes through the same
 * `expo-file-system` / XHR transports as every other upload, so the fraction a
 * screen shows is bytes actually sent, never a guess.
 *
 * **A failed upload never clears the current cover.** The pointer is only
 * written after the bytes are stored, so a rejected file leaves the existing
 * cover (or the default band) in place and reports the server's message.
 *
 * **Removal is explicit, not an upload of nothing.** `removeCover` sends
 * `DELETE /profile/cover`, which only clears after the server has answered.
 */
import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  fetchCoverImage,
  removeCoverImage,
  uploadCoverImage,
} from '@/api/coverImage';
import { ApiError } from '@/api/errors';
import type { UploadProgress } from '@/api/media';
import { queryKeys } from '@/api/queryKeys';
import { pickPhotoFromLibrary } from '@/lib/photoPicker';
import type { CoverImageRead } from '@/types/profile';

/** What happened. `cancelled` is a person changing their mind, not a failure. */
export type CoverChangeOutcome =
  | { status: 'saved'; cover: CoverImageRead | null }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

export interface CoverImageChange {
  /** Pick, upload, and point the account at the result. Never throws. */
  changeCover: () => Promise<CoverChangeOutcome>;
  /** Clear the pointer (keep the bytes). Never throws. */
  removeCover: () => Promise<CoverChangeOutcome>;
  /** True while an upload or remove is on the wire. */
  isBusy: boolean;
  /** True while the upload bytes are moving — drives the progress bar. */
  isUploading: boolean;
  /** Real bytes-sent fraction from the upload task, 0..1, or null when idle. */
  fraction: number | null;
  /** The server's own message when something failed, else null. */
  problem: string | null;
  dismissProblem: () => void;
  /** The current cover, or null when none is stored. */
  cover: CoverImageRead | null;
  /** True while the initial cover read is still loading. */
  isLoading: boolean;
}

function messageFor(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'The cover could not be saved. Check your connection and try again.';
}

export function useCoverImageChange(): CoverImageChange {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const [fraction, setFraction] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  // A double tap happens before React re-renders, so a ref is what actually
  // serialises the work; `busy` is the render-visible mirror of it.
  const running = useRef(false);

  const coverQuery = useQuery({
    queryKey: queryKeys.cover,
    queryFn: fetchCoverImage,
    staleTime: 30_000,
  });

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.cover });
    // The profile aggregate also renders the header (its own cover band), so
    // a cover change refreshes it too.
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    // `avatarDependent` is `['users']`, which covers every `publicProfile(id)`
    // key — the surface a viewer sees this cover on.
    void queryClient.invalidateQueries({ queryKey: queryKeys.avatarDependent });
  }, [queryClient]);

  const changeCover = useCallback(async (): Promise<CoverChangeOutcome> => {
    if (running.current) return { status: 'cancelled' };
    running.current = true;
    setBusy(true);
    setProblem(null);
    setFraction(null);

    try {
      const picked = await pickPhotoFromLibrary();
      if (picked.status === 'cancelled') return { status: 'cancelled' };
      if (picked.status !== 'picked') {
        setProblem(picked.message);
        return { status: 'failed', message: picked.message };
      }

      setUploading(true);
      const cover = await uploadCoverImage(picked.media, (progress: UploadProgress) =>
        setFraction(progress.fraction),
      );
      setFraction(null);
      setUploading(false);
      invalidate();
      return { status: 'saved', cover };
    } catch (error: unknown) {
      setUploading(false);
      setFraction(null);
      const message = messageFor(error);
      setProblem(message);
      return { status: 'failed', message };
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [invalidate]);

  const removeCover = useCallback(async (): Promise<CoverChangeOutcome> => {
    if (running.current) return { status: 'cancelled' };
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await removeCoverImage();
      invalidate();
      return { status: 'saved', cover: null };
    } catch (error: unknown) {
      const message = messageFor(error);
      setProblem(message);
      return { status: 'failed', message };
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [invalidate]);

  return {
    changeCover,
    removeCover,
    isBusy: busy,
    isUploading: uploading,
    fraction,
    problem,
    dismissProblem: () => setProblem(null),
    cover: coverQuery.data ?? null,
    isLoading: coverQuery.isPending,
  };
}
