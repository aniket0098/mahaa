/**
 * Server-decided post-authentication navigation.
 *
 * This lives apart from `roleHome.ts` on purpose: that module is pure data with no
 * imports, which is what lets the routing rules be unit tested in Node. This one
 * needs a `QueryClient` and the network, so it cannot live there without dragging
 * React Query into a pure test.
 *
 * One function, called by every entry point (signup, login, boot, session
 * restore). The bug this replaces was four call sites each deciding for itself:
 * signup navigated straight to the role's home, so a brand-new account skipped
 * onboarding entirely and landed on a dashboard built from an empty profile.
 */

import type { QueryClient } from '@tanstack/react-query';

import { fetchOnboardingState } from '@/api/onboarding';
import { queryKeys } from '@/api/queryKeys';
import { entryPathForRole } from '@/auth/roleHome';

/**
 * Where a freshly signed-in person should land, according to the **server**.
 *
 * A failed read is not an onboarding answer. Callers keep the authenticated
 * session and show a retry state; treating a timeout as "unfinished" used to
 * send returning users into the Basic profile step even though their saved
 * server state was complete.
 */
export async function resolveEntryPath(queryClient: QueryClient, role: string): Promise<string> {
  if (role === 'admin') return entryPathForRole(role);

  const state = await queryClient.fetchQuery({
    queryKey: queryKeys.onboarding,
    queryFn: fetchOnboardingState,
    // The token was stored moments ago, so a cached answer from before sign-in
    // (a previous account, or none at all) must never be reused.
    staleTime: 0,
  });
  return entryPathForRole(role, state);
}
