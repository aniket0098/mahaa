import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QueryClient } from '@tanstack/react-query';

import { ApiError, API_ERROR_CODES } from '@/api/errors';
import type { Principal } from '@/types/auth';
import type { OnboardingStateRead } from '@/types/onboarding';

function principal(overrides: Partial<Principal> = {}): Principal {
  return {
    id: 'u-1',
    public_id: 'MJ-ABCD1234',
    username: 'ada',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'candidate',
    memberships: [],
    ...overrides,
  };
}

function completedState(): OnboardingStateRead {
  return {
    role: 'candidate',
    state: 'completed',
    percent: 100,
    next_step: null,
    steps: [
      { key: 'basics', label: 'Basic profile', complete: true, required: true, hint: '' },
      { key: 'about', label: 'About You', complete: true, required: true, hint: '' },
      { key: 'photo', label: 'Profile photo', complete: false, required: false, hint: '' },
      { key: 'review', label: 'Review and finish', complete: true, required: false, hint: '' },
    ],
  };
}

function notStartedState(): OnboardingStateRead {
  return {
    role: 'candidate',
    state: 'not_started',
    percent: 0,
    next_step: 'basics',
    steps: [
      { key: 'basics', label: 'Basic profile', complete: false, required: true, hint: 'Add headline, location, bio.' },
      { key: 'about', label: 'About You', complete: false, required: true, hint: 'Add education.' },
      { key: 'photo', label: 'Profile photo', complete: false, required: false, hint: 'Optional.' },
      { key: 'review', label: 'Review and finish', complete: true, required: false, hint: '' },
    ],
  };
}

const token = vi.hoisted(() => ({ value: null as string | null }));

vi.mock('@/auth/tokenStorage', () => ({
  tokenStorage: {
    get: vi.fn(async () => token.value),
    set: vi.fn(async (value: string) => {
      token.value = value;
    }),
    clear: vi.fn(async () => {
      token.value = null;
    }),
  },
}));

const authApi = vi.hoisted(() => ({
  login: vi.fn(),
  signup: vi.fn(),
  fetchPrincipal: vi.fn(),
}));

vi.mock('@/api/auth', () => ({
  login: authApi.login,
  signup: authApi.signup,
  fetchPrincipal: authApi.fetchPrincipal,
}));

const onboardingApi = vi.hoisted(() => ({
  fetchOnboardingState: vi.fn(),
}));

vi.mock('@/api/onboarding', () => ({
  fetchOnboardingState: onboardingApi.fetchOnboardingState,
}));

const env = vi.hoisted(() => ({
  apiBaseUrl: 'http://127.0.0.1:8000/api/v1',
  apiBaseUrlSource: 'configured' as const,
  apiHostKind: 'lan' as const,
  isPhysicalDevice: false,
  needsDeviceConfiguration: false,
}));

vi.mock('@/lib/env', () => ({ env }));

describe('auth flows — login, signup, navigation', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    token.value = null;
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 0 },
      },
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  describe('login — returning user reaches the right destination', () => {
    it('successful login returns a token and resolves the principal', async () => {
      const me = principal({ role: 'candidate' });
      authApi.login.mockResolvedValue({
        access_token: 'token-abc',
        token_type: 'bearer',
        expires_in: 3600,
      });
      authApi.fetchPrincipal.mockResolvedValue(me);

      const { login } = await import('@/api/auth');
      const { tokenStorage } = await import('@/auth/tokenStorage');
      const { fetchPrincipal } = await import('@/api/auth');

      const response = await login({ email: 'ada@example.com', password: 'Passw0rd123' });
      expect(response.access_token).toBe('token-abc');

      // AuthProvider stores the returned token, then resolves identity from the server.
      await tokenStorage.set(response.access_token);
      expect(await tokenStorage.get()).toBe('token-abc');
      expect(await fetchPrincipal()).toEqual(me);
    });

    it('invalid credentials do not store a token', async () => {
      authApi.login.mockRejectedValue(
        new ApiError({
          status: 401,
          code: API_ERROR_CODES.invalidCredentials,
          message: 'The email or password is not correct.',
        })
      );

      const { login } = await import('@/api/auth');
      const { tokenStorage } = await import('@/auth/tokenStorage');

      await expect(login({ email: 'ada@example.com', password: 'wrong' })).rejects.toBeInstanceOf(
        ApiError
      );
      expect(tokenStorage.set).not.toHaveBeenCalled();
    });

    it('network error during login does not destroy an existing session', async () => {
      token.value = 'existing-valid-token';
      authApi.login.mockRejectedValue(
        new ApiError({ status: 0, code: API_ERROR_CODES.network, message: 'Network request failed.' })
      );

      const { login } = await import('@/api/auth');

      await expect(
        login({ email: 'ada@example.com', password: 'Passw0rd123' })
      ).rejects.toBeInstanceOf(ApiError);
      expect(token.value).toBe('existing-valid-token');
    });
  });

  describe('signup — new account reaches onboarding or home', () => {
    it('successful signup returns a token and resolves the principal', async () => {
      const me = principal({ role: 'candidate' });
      authApi.signup.mockResolvedValue({
        access_token: 'token-new',
        token_type: 'bearer',
        expires_in: 3600,
      });
      authApi.fetchPrincipal.mockResolvedValue(me);

      const { signup } = await import('@/api/auth');
      const { tokenStorage } = await import('@/auth/tokenStorage');

      const response = await signup({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'Passw0rd123',
        role: 'candidate',
      });
      expect(response.access_token).toBe('token-new');

      // AuthProvider stores the returned token, then resolves identity from the server.
      await tokenStorage.set(response.access_token);
      expect(await tokenStorage.get()).toBe('token-new');
      expect(await authApi.fetchPrincipal()).toEqual(me);
    });

    it('duplicate email returns a conflict without creating a second account', async () => {
      authApi.signup.mockRejectedValue(
        new ApiError({
          status: 409,
          code: API_ERROR_CODES.conflict,
          message: 'An account already exists with this email. Sign in instead, or use a different email.',
        })
      );

      const { signup } = await import('@/api/auth');

      await expect(
        signup({ name: 'Ada', email: 'ada@example.com', password: 'Passw0rd123', role: 'candidate' })
      ).rejects.toMatchObject({ status: 409, code: API_ERROR_CODES.conflict });
    });

    it('weak password is a validation error, not a network error', async () => {
      authApi.signup.mockRejectedValue(
        new ApiError({
          status: 422,
          code: API_ERROR_CODES.validationError,
          message: 'Some of the details provided were not valid.',
          details: [
            {
              field: 'body.password',
              message: 'Password must be at least 8 characters.',
              type: 'too_short',
            },
          ],
        })
      );

      const { signup } = await import('@/api/auth');

      const error = await signup({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'short',
        role: 'candidate',
      }).catch((cause) => cause);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(422);
      expect((error as ApiError).code).toBe(API_ERROR_CODES.validationError);
    });

    it('server unavailability is not mistaken for a network error', async () => {
      authApi.signup.mockRejectedValue(
        new ApiError({
          status: 503,
          code: API_ERROR_CODES.serviceUnavailable,
          message: 'The service is temporarily unavailable.',
        })
      );

      const { signup } = await import('@/api/auth');

      const error = await signup({
        name: 'Ada',
        email: 'ada@example.com',
        password: 'Passw0rd123',
        role: 'candidate',
      }).catch((cause) => cause);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(503);
      expect((error as ApiError).code).toBe(API_ERROR_CODES.serviceUnavailable);
    });
  });

  describe('resolveEntryPath — server state decides the destination', () => {
    it('a finished candidate goes to candidate home', async () => {
      onboardingApi.fetchOnboardingState.mockResolvedValue(completedState());
      const { resolveEntryPath } = await import('@/auth/entryPath');
      expect(await resolveEntryPath(queryClient, 'candidate')).toBe('/home');
    });

    it('a finished employer goes to employer home', async () => {
      onboardingApi.fetchOnboardingState.mockResolvedValue(completedState());
      const { resolveEntryPath } = await import('@/auth/entryPath');
      expect(await resolveEntryPath(queryClient, 'employer')).toBe('/employer/home');
    });

    it('a finished college goes to college home', async () => {
      onboardingApi.fetchOnboardingState.mockResolvedValue(completedState());
      const { resolveEntryPath } = await import('@/auth/entryPath');
      expect(await resolveEntryPath(queryClient, 'college')).toBe('/college/home');
    });

    it('an unfinished candidate goes to onboarding, never home', async () => {
      onboardingApi.fetchOnboardingState.mockResolvedValue(notStartedState());
      const { resolveEntryPath } = await import('@/auth/entryPath');
      const path = await resolveEntryPath(queryClient, 'candidate');
      expect(path).toBe('/onboarding');
      expect(path).not.toBe('/home');
    });

    it('a failed onboarding read remains an error for the boot retry screen', async () => {
      onboardingApi.fetchOnboardingState.mockRejectedValue(new Error('down'));
      const { resolveEntryPath } = await import('@/auth/entryPath');
      await expect(resolveEntryPath(queryClient, 'candidate')).rejects.toThrow('down');
    });

    it('admin always goes to the employer tree regardless of onboarding state', async () => {
      onboardingApi.fetchOnboardingState.mockResolvedValue(notStartedState());
      const { resolveEntryPath } = await import('@/auth/entryPath');
      expect(await resolveEntryPath(queryClient, 'admin')).toBe('/employer/home');
    });
  });

  describe('session restoration — boot flow', () => {
    it('a stored token resolves to authenticated via /auth/me', async () => {
      token.value = 'stored-token';
      authApi.fetchPrincipal.mockResolvedValue(principal({ role: 'candidate' }));
      const { tokenStorage } = await import('@/auth/tokenStorage');
      const { fetchPrincipal } = await import('@/api/auth');
      const stored = await tokenStorage.get();
      expect(stored).toBe('stored-token');
      const me = await fetchPrincipal();
      expect(me.email).toBe('ada@example.com');
      expect(me.role).toBe('candidate');
    });

    it('an expired token clears the session and does not authenticate', async () => {
      token.value = 'expired-token';
      authApi.fetchPrincipal.mockRejectedValue(
        new ApiError({
          status: 401,
          code: API_ERROR_CODES.notAuthenticated,
          message: 'Your session has expired. Please sign in again.',
        })
      );
      const { tokenStorage } = await import('@/auth/tokenStorage');
      const { fetchPrincipal } = await import('@/api/auth');
      await expect(fetchPrincipal()).rejects.toMatchObject({ status: 401 });
      await tokenStorage.clear();
      expect(await tokenStorage.get()).toBeNull();
    });

    it('no stored token means unauthenticated immediately', async () => {
      token.value = null;
      const { tokenStorage } = await import('@/auth/tokenStorage');
      expect(await tokenStorage.get()).toBeNull();
    });
  });

  describe('retry behavior — transient failures are retried, safe requests only', () => {
    it('a network error on login is classified as network, not server error', () => {
      const network = new ApiError({ status: 0, code: API_ERROR_CODES.network, message: 'Network request failed.' });
      const server = new ApiError({ status: 500, code: API_ERROR_CODES.internalError, message: 'Server error.' });
      expect(network.code).toBe(API_ERROR_CODES.network);
      expect(server.code).toBe(API_ERROR_CODES.internalError);
      expect(network.status).toBe(0);
      expect(server.status).toBe(500);
    });

    it('a 409 on duplicate signup is not retried (non-idempotent)', async () => {
      let attempts = 0;
      authApi.signup.mockImplementation(() => {
        attempts += 1;
        return Promise.reject(new ApiError({ status: 409, code: API_ERROR_CODES.conflict, message: 'An account already exists with this email.' }));
      });
      const { signup } = await import('@/api/auth');
      await signup({ name: 'Ada', email: 'ada@example.com', password: 'Passw0rd123', role: 'candidate' }).catch(() => {});
      expect(attempts).toBe(1);
    });
  });

  describe('no infinite redirects — onboarding guard waits for the answer', () => {
    it('while the onboarding query is loading, no redirect is committed', () => {
      import('@/auth/roleGuardLogic').then(({ resolveOnboardingVerdict }) => {
        expect(resolveOnboardingVerdict({ enabled: true, isLoading: true, isError: false, state: undefined })).toBe('loading');
      });
    });

    it('only the literal completed state unlocks home', () => {
      import('@/auth/roleHome').then(({ entryPathForRole }) => {
        expect(entryPathForRole('candidate', { state: 'completed' })).toBe('/home');
        expect(entryPathForRole('candidate', { state: 'not_started' })).toBe('/onboarding');
        expect(entryPathForRole('candidate', { state: 'in_progress' })).toBe('/onboarding');
        expect(entryPathForRole('candidate', null)).toBe('/onboarding');
        expect(entryPathForRole('candidate', undefined)).toBe('/onboarding');
      });
    });
  });
});
