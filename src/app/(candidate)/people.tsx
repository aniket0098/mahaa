/**
 * People — the dedicated people-discovery screen (`/people`).
 *
 * Home's search field is a glance: a compact pill that expands into the top bar
 * with results dropping beneath it. This is the place a reader goes to *browse*
 * people on purpose — a full-width search field, their recent searches, and the
 * complete result list — reached from Home's "View all people" row.
 *
 * It reuses the same three modules Home does, deliberately:
 *
 *  - `usePeopleSearch` — the one debounced `GET /users/lookup` (min 2 chars,
 *    300 ms, per-term cache key so a stale answer cannot replace the current
 *    term, self excluded server-side and again client-side);
 *  - `PeopleSearchResults` — the same row, so a person renders identically here
 *    and under Home's pill, and the Connect/Requested/Accept/Connected pill comes
 *    from the shared `usePersonConnection` hook;
 *  - `useRecentSearches` — the device-local history, recorded only for a
 *    *completed* search (a result opened or the field submitted).
 *
 * Nothing is invented here: there is no filter, facet or sort the lookup cannot
 * serve, no suggested-people list (there is no suggestions endpoint), and no
 * result that did not come back from the server. The one honest limit — the
 * lookup returns at most 20 rows and has no cursor — is stated in the copy
 * rather than papered over with a fake "Load more".
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { BackButton } from '@/components/ui/BackButton';
import { Screen } from '@/components/ui/Screen';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { useAuth } from '@/auth/AuthContext';
import { PeopleSearchResults } from '@/features/people/PeopleSearchResults';
import { PEOPLE_MIN_QUERY_LENGTH, usePeopleSearch } from '@/features/people/usePeopleSearch';
import { useRecentSearches } from '@/features/people/useRecentSearches';
import { colors, layout, radius, spacing } from '@/theme/tokens';
import type { UserSummary } from '@/types/onboarding';

const SEARCH_ICON = { ios: 'magnifyingglass', android: 'search' } as const;
const CLEAR_ICON = { ios: 'xmark.circle.fill', android: 'cancel' } as const;

export default function PeopleScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const { principal } = useAuth();
  const selfPublicId = principal?.public_id ?? null;

  const [query, setQuery] = useState(typeof q === 'string' ? q : '');

  // The latest term, mirrored into a ref *in the change handler* (never during
  // render) so the memoised result rows receive a stable `onOpenPerson` and do
  // not repaint on every keystroke just because the term string changed.
  const termRef = useRef(query.trim());
  const onChangeQuery = useCallback((value: string) => {
    termRef.current = value.trim();
    setQuery(value);
  }, []);

  const search = usePeopleSearch(query, selfPublicId);
  const { recent, record, remove, clear } = useRecentSearches();

  const trimmed = query.trim();
  const hasQuery = trimmed.length >= PEOPLE_MIN_QUERY_LENGTH;
  const isSearching = search.isDebouncing || search.isPending;

  // A tap on a result is a completed search — record the term it came from, so
  // it can be re-run from the history list next time. Stable identity, so the
  // memoised rows do not repaint while the reader types.
  const openPerson = useCallback(
    (_person: UserSummary) => {
      record(termRef.current);
    },
    [record],
  );

  const runRecent = useCallback(
    (term: string) => {
      termRef.current = term;
      setQuery(term);
      record(term);
    },
    [record],
  );

  const submit = useCallback(() => {
    record(termRef.current);
  }, [record]);

  const clearQuery = useCallback(() => {
    termRef.current = '';
    setQuery('');
  }, []);

  const recentRows = useMemo(
    () =>
      recent.map((term) => (
        <View key={term} style={styles.recentRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Search again for ${term}`}
            accessibilityHint="Re-runs this search"
            onPress={() => runRecent(term)}
            style={({ pressed }) => [styles.recentTerm, pressed ? styles.recentTermPressed : null]}>
            <AppIcon
              name={{ ios: 'clock.arrow.circlepath', android: 'history' }}
              size={16}
              color={colors.colorTextTertiary}
            />
            <AppText variant="body" numberOfLines={1} style={styles.recentLabel}>
              {term}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${term} from recent searches`}
            hitSlop={layout.hitSlop}
            onPress={() => remove(term)}
            style={styles.recentRemove}>
            <AppIcon name={CLEAR_ICON} size={16} color={colors.colorTextTertiary} />
          </Pressable>
        </View>
      )),
    [recent, runRecent, remove],
  );

  return (
    <Screen testID="people-screen">
      <BackButton />

      <AppText variant="h1" accessibilityRole="header" style={styles.title}>
        People
      </AppText>

      {/* The field is a real 48px input, not a pill: this screen exists to type. */}
      <View style={styles.field}>
        <AppIcon name={SEARCH_ICON} size={18} color={colors.colorTextTertiary} />
        <TextInput
          accessibilityLabel="Search people by name, username or public ID"
          style={styles.input}
          value={query}
          onChangeText={onChangeQuery}
          onSubmitEditing={submit}
          placeholder="Search people by name or @username"
          placeholderTextColor={colors.colorTextTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={layout.hitSlop}
            onPress={clearQuery}
            style={styles.clear}>
            <AppIcon name={CLEAR_ICON} size={18} color={colors.colorTextTertiary} />
          </Pressable>
        ) : null}
      </View>

      {/* Below the minimum length: history (if any) and an honest hint. Above it:
          the live results, with loading / empty / error kept distinct. */}
      {!hasQuery ? (
        <>
          {recent.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText variant="label" uppercase tone="tertiary">
                  Recent searches
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear all recent searches"
                  onPress={clear}
                  style={styles.clearAll}>
                  <AppText variant="caption" weight="semibold" tone="accent">
                    Clear all
                  </AppText>
                </Pressable>
              </View>
              {recentRows}
            </View>
          ) : null}

          <AppText variant="small" tone="secondary" style={styles.hint}>
            {`Type at least ${PEOPLE_MIN_QUERY_LENGTH} characters to find people. A name reaches only members who are discoverable; an @username or public ID always resolves.`}
          </AppText>
        </>
      ) : (
        <>
          {isSearching ? (
            <View style={styles.stack}>
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </View>
          ) : null}

          {search.isError ? (
            <StatusBanner
              title="Couldn't search people"
              description={search.error}
              onRetry={search.refetch}
            />
          ) : null}

          {search.isEmpty ? (
            <StatusBanner
              tone="info"
              title={`No people match \u201C${trimmed}\u201D`}
              description="Try a different name, or an exact @username or public ID."
            />
          ) : null}

          <PeopleSearchResults
            people={search.people}
            selfPublicId={selfPublicId}
            onOpenPerson={openPerson}
          />

          {!isSearching && !search.isError && search.people.length > 0 ? (
            <AppText variant="caption" tone="tertiary" style={styles.hint}>
              Showing the closest matches for this search.
            </AppText>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },
  field: {
    alignItems: 'center',
    backgroundColor: colors.colorBgSurface,
    borderColor: colors.colorBorder,
    borderRadius: radius.control,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    height: layout.inputHeight,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  input: {
    color: colors.colorTextPrimary,
    flex: 1,
    fontSize: 15,
    height: '100%',
    paddingVertical: 0,
  },
  clear: {
    alignItems: 'center',
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  clearAll: {
    justifyContent: 'center',
    minHeight: layout.touchTargetSecondary,
    paddingHorizontal: spacing.sm,
  },
  recentRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: layout.touchTargetSecondary,
  },
  recentTerm: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: layout.touchTargetSecondary,
  },
  recentTermPressed: {
    opacity: 0.6,
  },
  recentLabel: {
    flex: 1,
  },
  recentRemove: {
    alignItems: 'center',
    height: layout.touchTargetSecondary,
    justifyContent: 'center',
    width: layout.touchTargetSecondary,
  },
  stack: {
    gap: spacing.md,
  },
  hint: {
    marginTop: spacing.sm,
  },
});



