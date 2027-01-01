/**
 * Auth session provider — the mobile counterpart of
 * `apps/web/src/auth/AuthProvider.tsx`.
 *
 * Resolution model (no flash of incorrect navigation):
 *   loading -> authenticated | unauthenticated | forbidden
 *
 * - on mount: with a stored token, the session resolves via `/auth/me` and the
 *   app stays in `loading` until the server answers;
 * - without a token the state settles as `unauthenticated` immediately;
 * - a *genuine* auth failure — a 401 (invalid/expired token) or a 403
 *   (suspended account) from `/auth/me` — clears the token and demotes the
 *   session; a *transient* failure (network error, timeout, 5xx) preserves the
 *   token, holds `loading`, and exposes a retry (`sessionError` +
 *   `retrySession`), so a momentary blip never logs a valid user out. The
 *   decision itself lives in the pure `@/auth/sessionState` module.
 *
 * **The realtime socket is part of this provider's job**, opened on
 * `authenticated` and closed on `unauthenticated`/`logout`. It is here rather
 * than in a screen because it has to outlive any one screen (a socket torn down
 * on Home's unmount would stop the feed updating from a detail route) and because
 * the token it authenticates with is the one this provider manages.
 *
 * The only intentional difference from the web provider is that secure-store
 * reads/writes are asynchronous, so `login`/`signup`/`logout` are async here.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { API_ERROR_CODES, ApiError } from '@/api/errors';
import { fetchPrincipal, login as loginRequest, signup as signupRequest } from '@/api/auth';
import { apiClient } from '@/api/client';
import { clearMediaAuth, primeMediaAuth } from '@/api/media';
import { resetPlayback } from '@/features/feed/feedPlayback';
import { AuthContext, type AuthContextValue } from '@/auth/AuthContext';
import { shouldHandleUnauthorizedToken, transitionOnResolution } from '@/auth/sessionState';
import { tokenStorage } from '@/auth/tokenStorage';
import { pushDeviceStore } from '@/notifications/deviceStore';
import { unregisterForPush } from '@/notifications/push';
import { bindRealtimeToQueryCache } from '@/realtime/queryBridge';
import { realtimeClient } from '@/realtime/client';
import type { AuthStatus, LoginFormValues, Principal, SignupFormValues } from '@/types/auth';

interface AuthProviderProps {
  children: ReactNode;
}

/**
 * How long logout waits for the unregister before giving up on it.
 *
 * Short enough that a user never perceives a stall, long enough for a healthy
 * request on a normal connection. This is the only reason logout is not
 * instantaneous, so it is deliberately a small number.
 */
const LOGOUT_PUSH_TIMEOUT_MS = 2_000;

/** Drop a late credential only while it is still the token in storage. */
async function clearTokenIfStillStored(token: string): Promise<void> {
  await tokenStorage.clearIfMatches(token);
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [principal, setPrincipal] = useState<Principal | null>(null);
  /**
   * A retryable message for a *transient* session-resolve failure (network,
   * timeout, 5xx). `null` otherwise. Exposed so a screen can offer a retry
   * instead of leaving a valid user on an endless spinner — see `retrySession`.
   */
  const [sessionError, setSessionError] = useState<string | null>(null);
  /** Credentials requests are ordered separately from startup session reads. */
  const credentialAttempt = useRef(0);
  /** Latest token returned by a successful login/signup, including while storing it. */
  const acceptedCredentialToken = useRef<string | null>(null);
  /**
   * Monotonic id for each resolution attempt (startup plus every retry). A
   * result is applied only while its attempt is still the latest, which closes
   * two races at once: a slow earlier attempt can never overwrite a newer one,
   * and a mid-flight 401 that demotes the session cannot be undone by a resolve
   * that was already in flight when it fired.
   */
  const resolveAttempt = useRef(0);

  useEffect(() => {
    const unsubscribe = apiClient.onUnauthorized((rejectedToken) => {
      if (!shouldHandleUnauthorizedToken(rejectedToken, acceptedCredentialToken.current)) return;
      // A genuine main-API 401 during an active session (expired/revoked token).
      // The client has already cleared the shared token; here we demote the
      // session and supersede any in-flight resolve so its late success cannot
      // resurrect a session this 401 just invalidated. (A message-service 401
      // never reaches this listener — that client does not own the session.)
      resolveAttempt.current += 1;
      setPrincipal(null);
      setSessionError(null);
      setStatus('unauthenticated');
    });
    return unsubscribe;
  }, []);

  const resolveSession = useCallback(async () => {
    const attempt = (resolveAttempt.current += 1);

    const stored = await tokenStorage.get();
    if (attempt !== resolveAttempt.current) return;
    if (!stored) {
      setPrincipal(null);
      setSessionError(null);
      setStatus('unauthenticated');
      return;
    }

    try {
      const me = await fetchPrincipal();
      if (attempt !== resolveAttempt.current) return;
      const transition = transitionOnResolution({ ok: true, principal: me });
      setPrincipal(transition.principal);
      setSessionError(transition.sessionError);
      setStatus(transition.status);
    } catch (error) {
      if (attempt !== resolveAttempt.current) return;
      // Only a genuine invalid/expired session clears the token. A network
      // error, timeout or 5xx keeps it, holds `loading`, and surfaces a retry —
      // so a momentary connectivity blip never logs a valid user out.
      const transition = transitionOnResolution({ ok: false, error });
      if (transition.clearToken) {
        await clearTokenIfStillStored(stored);
      }
      if (attempt !== resolveAttempt.current) return;
      setPrincipal(transition.principal);
      setSessionError(transition.sessionError);
      setStatus(transition.status);
    }
  }, []);

  useEffect(() => {
    // `resolveSession` awaits storage before its first setState, so no state is
    // written synchronously here — but the rule cannot see through the async
    // function. Suppressed locally rather than restructuring the Phase 20
    // transient-failure/retry behaviour this effect drives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void resolveSession();
  }, [resolveSession]);

  /**
   * Re-run session validation after a transient failure. Offered on the context
   * so the cold-start screen can present it once connectivity returns; calling
   * it simply starts a fresh resolution attempt.
   */
  const retrySession = useCallback(() => {
    setSessionError(null);
    void resolveSession();
  }, [resolveSession]);

  /**
   * The realtime session, tied to the one this provider already owns.
   *
   * **This is where the socket is opened, and it was missing entirely.** The
   * transport, the heartbeat, the reconnect backoff and the event-to-query bridge
   * all existed and were unit tested, but nothing ever called `connect()`, so no
   * socket was ever opened: `post.created` arrived at nobody, and every realtime
   * test passed against a client the app itself never used. A second user's post
   * could therefore only reach the feed by pull-to-refresh.
   *
   * Three properties, in order of importance:
   *
   * 1. **Connected exactly while signed in.** The effect keys on `status`, so a
   *    logout closes the socket and a sign-in opens it — no timer, no manual
   *    call from each screen.
   * 2. **Bound once.** `bindRealtimeToQueryCache` subscribes to the shared
   *    client; a second bind would apply every event twice. The unsubscriber is
   *    held in a ref so the teardown actually runs.
   * 3. **Failures are not session failures.** A WebSocket the server refuses (an
   *    expired token, a blocked upgrade) must never strand somebody on a spinner
   *    or throw during sign-in: the feed still loads over REST, which is the
   *    source of truth. So the connect is not awaited and cannot reject here.
   */
  const unbindRealtime = useRef<(() => void) | null>(null);

  const startRealtime = useCallback(() => {
    if (unbindRealtime.current) return;
    const client = realtimeClient();
    unbindRealtime.current = bindRealtimeToQueryCache();
    // Not awaited: the socket reconnects on its own schedule, and blocking the
    // sign-in on a handshake it does not need would be a worse failure than a
    // missed frame. `.catch` is defensive — `connect()` already swallows its own
    // socket-construction errors.
    void client.connect().catch(() => {
      // The transport reports its own state; a missing socket degrades to REST.
    });
  }, []);

  const stopRealtime = useCallback(() => {
    unbindRealtime.current?.();
    unbindRealtime.current = null;
    void realtimeClient().disconnectForLogout();
  }, []);

  useEffect(() => {
    if (status !== 'authenticated') return;
    // The media token cache is filled here rather than per screen: the API serves
    // media bytes only to authenticated callers, so an image in a feed card
    // cannot load until the session's token is in memory.
    void primeMediaAuth();
    startRealtime();
    return () => stopRealtime();
  }, [status, startRealtime, stopRealtime]);

  const login = useCallback(
    async (values: LoginFormValues) => {
      const credential = ++credentialAttempt.current;
      const token = await loginRequest(values);
      if (credential !== credentialAttempt.current) {
        throw new ApiError({ message: 'Sign-in was cancelled.', code: API_ERROR_CODES.aborted });
      }
      acceptedCredentialToken.current = token.access_token;
      // Supersede the startup `/auth/me` read before it can settle from an empty
      // store and overwrite a sign-in that just succeeded. Do this only after
      // credentials succeed so a failed attempt cannot cancel a valid restored
      // session and leave the provider stuck in `loading`.
      const attempt = ++resolveAttempt.current;
      setSessionError(null);

      await tokenStorage.set(token.access_token);
      if (attempt !== resolveAttempt.current) {
        await clearTokenIfStillStored(token.access_token);
        throw new ApiError({ message: 'Sign-in was cancelled.', code: API_ERROR_CODES.aborted });
      }
      // A fresh credential may belong to a different account. Drop data bound to
      // the previous identity before the first authenticated read for this one.
      clearMediaAuth();
      resetPlayback();
      stopRealtime();
      queryClient.clear();
      setPrincipal(null);
      setStatus('loading');

      try {
        const me = await fetchPrincipal();
        if (attempt !== resolveAttempt.current) {
          await clearTokenIfStillStored(token.access_token);
          throw new ApiError({ message: 'Sign-in was cancelled.', code: API_ERROR_CODES.aborted });
        }
        setPrincipal(me);
        setSessionError(null);
        setStatus('authenticated');
        return me;
      } catch (error) {
        // A network/timeout/5xx after credentials were accepted says nothing
        // about the token. Keep it and offer the provider's session retry. A
        // genuine 401/403 follows the same invalid/forbidden handling as boot.
        if (attempt === resolveAttempt.current) {
          const transition = transitionOnResolution({ ok: false, error });
          if (transition.clearToken) await clearTokenIfStillStored(token.access_token);
          if (attempt === resolveAttempt.current) {
            setPrincipal(transition.principal);
            setSessionError(transition.sessionError);
            setStatus(transition.status);
          }
        }
        throw error;
      }
    },
    [queryClient, stopRealtime],
  );

  const signup = useCallback(
    async (values: SignupFormValues) => {
      const credential = ++credentialAttempt.current;
      const token = await signupRequest(values);
      if (credential !== credentialAttempt.current) {
        throw new ApiError({ message: 'Sign-up was cancelled.', code: API_ERROR_CODES.aborted });
      }
      acceptedCredentialToken.current = token.access_token;
      const attempt = ++resolveAttempt.current;
      setSessionError(null);

      await tokenStorage.set(token.access_token);
      if (attempt !== resolveAttempt.current) {
        await clearTokenIfStillStored(token.access_token);
        throw new ApiError({ message: 'Sign-up was cancelled.', code: API_ERROR_CODES.aborted });
      }
      clearMediaAuth();
      resetPlayback();
      stopRealtime();
      queryClient.clear();
      setPrincipal(null);
      setStatus('loading');

      try {
        const me = await fetchPrincipal();
        if (attempt !== resolveAttempt.current) {
          await clearTokenIfStillStored(token.access_token);
          throw new ApiError({ message: 'Sign-up was cancelled.', code: API_ERROR_CODES.aborted });
        }
        setPrincipal(me);
        setSessionError(null);
        setStatus('authenticated');
        return me;
      } catch (error) {
        if (attempt === resolveAttempt.current) {
          const transition = transitionOnResolution({ ok: false, error });
          if (transition.clearToken) await clearTokenIfStillStored(token.access_token);
          if (attempt === resolveAttempt.current) {
            setPrincipal(transition.principal);
            setSessionError(transition.sessionError);
            setStatus(transition.status);
          }
        }
        throw error;
      }
    },
    [queryClient, stopRealtime],
  );

  /**
   * Update the principal's displayed name without a round trip to the server.
   * Called after a successful account-name save so the new name appears
   * immediately everywhere the principal is rendered (dashboard header, etc.).
   * Query invalidation refreshes the server-derived copies.
   */
  const updatePrincipal = useCallback((name: string) => {
    setPrincipal((prev) => (prev ? { ...prev, name } : null));
  }, []);

  /**
   * Clear the session, unregistering the push device first.
   *
   * **The unregister is best-effort and bounded.** A user tapping "log out" on a
   * flaky connection must still be logged out: the request carries a short timeout
   * and its failure is swallowed, because the registration expires on its own and
   * the next sign-in re-registers idempotently. What must not happen is a logout
   * that hangs on a network call.
   *
   * It runs *before* `tokenStorage.clear()` because the call is authenticated —
   * clearing the token first would turn every unregister into a 401.
   *
   * **The query cache is dropped last, and that is the point.** Every screen's
   * data — this account's `me`, its profile, its feed, its connections — stays in
   * memory until now, so signing in as somebody else would render the previous
   * user's avatar, name and posts for as long as the cache's 5-minute `gcTime`
   * had not expired. `clearMediaAuth()` drops the mirrored bearer token for the
   * same reason: a signed-out session must not be able to read media bytes.
   */
  const logout = useCallback(async () => {
    // Invalidate any startup or credential-resolution request before the
    // best-effort push unregister can await the network. A late `/auth/me`
    // response must not resurrect the session after this logout began.
    credentialAttempt.current += 1;
    resolveAttempt.current += 1;
    acceptedCredentialToken.current = null;
    const deviceId = await pushDeviceStore.get();
    if (deviceId) {
      await Promise.race([
        unregisterForPush(deviceId),
        new Promise((resolve) => setTimeout(resolve, LOGOUT_PUSH_TIMEOUT_MS)),
      ]);
      await pushDeviceStore.clear();
    }
    await tokenStorage.clear();
    // The previous account's cached reads must not survive into the next session.
    clearMediaAuth();
    // A video the last session left registered as "active" would hold the feed's
    // single playback slot, so the next account's feed would have nothing able to
    // play. Cleared here for the same reason the query cache is: it is the last
    // moment we still know which session is ending.
    resetPlayback();
    // The socket goes with the session, here rather than only through the
    // `status` effect's cleanup: an authenticated socket that survives a logout
    // would keep this device in the room for the *next* account's events, and its
    // token is already gone. `disconnectForLogout` also drops the cached token, so
    // a reconnect cannot resurrect it.
    stopRealtime();
    queryClient.clear();
    setPrincipal(null);
    setSessionError(null);
    setStatus('unauthenticated');
  }, [queryClient, stopRealtime]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      principal,
      sessionError,
      retrySession,
      login,
      signup,
      updatePrincipal,
      logout,
    }),
    [status, principal, sessionError, retrySession, login, signup, updatePrincipal, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
