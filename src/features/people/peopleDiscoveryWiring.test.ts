/**
 * Wiring for Stage 38B's discovery surface — the seams between modules, not the
 * modules themselves.
 *
 * The pure rules are covered by `recentSearches.test.ts`, the row by
 * `peopleSearchWiring.test.ts`, and the cache helper by
 * `connectionCache.test.ts`. What can still silently break while every screen
 * looks right at a glance is the *connection* between them:
 *
 *  - the new `/people` screen must reuse the one people lookup and the one result
 *    row rather than growing a second of either;
 *  - it must be declared in the route inventory, or `routeTree.test.ts` fails and
 *    the screen is unreachable;
 *  - Home must actually link to it, and a tap must still open a profile by
 *    immutable public id;
 *  - the public profile must dispatch each relationship state to the matching
 *    verb — the bug this stage fixed was `send ?? cancel ?? accept`, which always
 *    resolves to `send` because all four are defined.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string) =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url).toString()), 'utf8');

const screenPath = fileURLToPath(
  new URL('../../app/(candidate)/people.tsx', import.meta.url).toString(),
);
const peopleScreen = read('../../app/(candidate)/people.tsx');
const navConfig = read('../../config/navConfig.ts');
const homeHeader = read('../home/DashboardHeader.tsx');
const resultsRow = read('PeopleSearchResults.tsx');
const publicProfile = read('../../app/(candidate)/user/[id].tsx');

describe('the /people screen exists and is declared', () => {
  it('has a screen file on disk', () => {
    expect(existsSync(screenPath)).toBe(true);
  });

  it('is in the route inventory, so it is reachable and the tree tests agree', () => {
    expect(navConfig).toContain("path: '/people'");
  });

  it('renders a back control, so it is never a dead end', () => {
    expect(peopleScreen).toContain('<BackButton />');
  });
});

describe('/people reuses the one lookup and the one row', () => {
  it('uses the shared debounced people search, not a second lookup', () => {
    expect(peopleScreen).toContain('usePeopleSearch(query, selfPublicId)');
    // No second request path may be introduced on this screen.
    expect(peopleScreen).not.toContain('lookupUsers');
    expect(peopleScreen).not.toContain('apiClient');
  });

  it('renders the same rows Home renders, so a person looks identical', () => {
    expect(peopleScreen).toContain('<PeopleSearchResults');
    expect(peopleScreen).toContain('selfPublicId={selfPublicId}');
  });

  it('keeps loading, empty and error as three distinct states', () => {
    expect(peopleScreen).toContain('search.isDebouncing || search.isPending');
    expect(peopleScreen).toContain('search.isEmpty');
    expect(peopleScreen).toContain('search.isError');
    expect(peopleScreen).toContain('onRetry={search.refetch}');
  });
});

describe('recent searches are recorded only for a completed search', () => {
  it('uses the shared recent-search hook', () => {
    expect(peopleScreen).toContain('useRecentSearches()');
  });

  it('records the term on open and on submit, from a stable callback', () => {
    expect(peopleScreen).toContain('record(termRef.current)');
    // The rows are memoised, so the callback must not be re-created per keystroke.
    expect(peopleScreen).toContain('const termRef = useRef');
  });

  it('lets a reader remove one entry and clear the list', () => {
    expect(peopleScreen).toContain('onPress={() => remove(term)}');
    expect(peopleScreen).toContain('onPress={clear}');
  });
});

describe('Home links into the full people screen', () => {
  it('shows recent searches while the field is empty', () => {
    expect(homeHeader).toContain('useRecentSearches()');
    expect(homeHeader).toContain('Recent searches');
  });

  it('offers a View all people row that carries the term over', () => {
    expect(homeHeader).toContain('View all people');
    expect(homeHeader).toContain('router.push(`/people?q=${encodeURIComponent(term)}`');
  });

  it('records a tap on a suggestion, through a stable callback', () => {
    expect(homeHeader).toContain('onOpenPerson={openPerson}');
    expect(resultsRow).toContain('onOpenPerson?.');
  });
});

describe('a result still opens the real profile', () => {
  it('navigates by immutable public id', () => {
    expect(resultsRow).toContain(
      'router.push(`/user/${encodeURIComponent(person.public_id)}`',
    );
  });
});

describe('the public profile dispatches by relationship state', () => {
  it('never falls through `send ?? cancel ?? accept`, which is always `send`', () => {
    expect(publicProfile).not.toContain('connection.send ?? connection.cancel');
  });

  it('binds each state to its own verb, and offers Decline for an incoming request', () => {
    expect(publicProfile).toContain("connection.kind === 'send'");
    expect(publicProfile).toContain("connection.kind === 'cancel'");
    expect(publicProfile).toContain("connection.kind === 'respond'");
    expect(publicProfile).toContain('run: connection.cancel');
    expect(publicProfile).toContain('run: connection.accept');
    expect(publicProfile).toContain('run: connection.decline');
  });

  it('opens a real conversation instead of pushing a non-existent route', () => {
    // `/conversations` is not a declared route; the thread has to be created by
    // the server first, from the person's internal user id.
    expect(publicProfile).not.toContain("router.push('/conversations'");
    expect(publicProfile).toContain('openConversation(userId)');
    expect(publicProfile).toContain('openMessageMutation.mutate(target.user_id)');
  });
});
