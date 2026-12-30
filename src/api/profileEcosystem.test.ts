/**
 * Regression tests for the Stage 37D profile-ecosystem API bindings.
 *
 * These pin the contract each new surface depends on:
 *
 *  - **Awards** — `GET`/`POST`/`PATCH`/`DELETE /profile/awards` plus
 *    `POST /profile/awards/{id}/verify-request`. The client must never send a
 *    `verification_status`: it is server-owned.
 *  - **Languages** — `GET`/`POST`/`PATCH`/`DELETE /profile/languages`, one row
 *    per (user, language).
 *  - **Cover** — `GET`/`PUT`/`DELETE /profile/cover`, which stores a *pointer* to
 *    an asset the caller already owns, never the bytes.
 *  - **Links** — `GET`/`POST`/`PATCH`/`DELETE /profile/links`, http(s) only.
 *
 * Same substitution as `users.test.ts`: the REAL `ApiClient` runs against a mocked
 * `fetch`, `tokenStorage` and `env`; nothing is stubbed at the transport layer.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ token: 'searcher-token' as string | null }));

vi.mock('@/auth/tokenStorage', () => ({
  tokenStorage: {
    get: async () => h.token,
    set: async (token: string) => {
      h.token = token;
    },
    clear: async () => {
      h.token = null;
    },
  },
}));

vi.mock('@/lib/env', () => ({
  env: {
    apiBaseUrl: 'http://api.test/api/v1',
    needsDeviceConfiguration: false,
  },
}));

// `@/api/media` reaches `expo-file-system` and `react-native`, which the Node
// runner cannot parse. The cover module imports it only for the shared raw-body
// upload; the pointer routes under test never touch it, so a stub keeps the
// native module out of the graph.
vi.mock('@/api/media', () => ({
  uploadPickedMedia: vi.fn(),
}));

type FetchMock = ReturnType<typeof vi.fn>;

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const AWARD = {
  id: 'aw1',
  title: "Dean's List",
  issuing_organization: 'State Board',
  description: null,
  award_date: '2026-05-01',
  category: 'academic',
  credential_id: null,
  verification_url: null,
  supporting_document_media_id: null,
  visibility: 'public' as const,
  verification_status: 'unverified' as const,
  verified_at: null,
  verified_by: null,
  created_at: '2026-05-01T00:00:00Z',
  updated_at: '2026-05-01T00:00:00Z',
};

const LANGUAGE = {
  id: 'lg1',
  language: 'English',
  proficiency: 'professional_working',
  is_native: false,
  created_at: '2026-05-01T00:00:00Z',
  updated_at: '2026-05-01T00:00:00Z',
};

beforeEach(() => {
  h.token = 'searcher-token';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function lastCall(fetchMock: FetchMock): [string, RequestInit] {
  return fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, RequestInit];
}

describe('awards API', () => {
  it('GETs /profile/awards with the bearer token', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(200, [AWARD]));
    vi.stubGlobal('fetch', fetchMock);

    const { fetchAwards } = await import('@/api/award');
    const result = await fetchAwards();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/profile/awards');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer searcher-token');
    expect(result).toEqual([AWARD]);
  });

  it('POSTs a create body and never sends a verification_status', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(201, AWARD));
    vi.stubGlobal('fetch', fetchMock);

    const { createAward } = await import('@/api/award');
    await createAward({
      title: "Dean's List",
      issuing_organization: 'State Board',
      category: 'academic',
    });

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/awards');
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('verification_status');
    expect(body.title).toBe("Dean's List");
  });

  it('PATCHes one award by encoded id', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(200, AWARD));
    vi.stubGlobal('fetch', fetchMock);

    const { updateAward } = await import('@/api/award');
    await updateAward('aw 1', { title: 'Updated' });

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/awards/aw%201');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ title: 'Updated' });
  });

  it('DELETEs one award by encoded id', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(204, null));
    vi.stubGlobal('fetch', fetchMock);

    const { deleteAward } = await import('@/api/award');
    await deleteAward('aw1');

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/awards/aw1');
    expect(init.method).toBe('DELETE');
  });

  it('asks for verification through the dedicated route', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(200, AWARD));
    vi.stubGlobal('fetch', fetchMock);

    const { requestAwardVerification } = await import('@/api/award');
    await requestAwardVerification('aw1');

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/awards/aw1/verify-request');
    expect(init.method).toBe('POST');
  });
});

describe('languages API', () => {
  it('GETs /profile/languages', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(200, [LANGUAGE]));
    vi.stubGlobal('fetch', fetchMock);

    const { fetchLanguages } = await import('@/api/language');
    const result = await fetchLanguages();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/profile/languages');
    expect(init.method).toBe('GET');
    expect(result).toEqual([LANGUAGE]);
  });

  it('POSTs a language claim', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(201, LANGUAGE));
    vi.stubGlobal('fetch', fetchMock);

    const { createLanguage } = await import('@/api/language');
    await createLanguage({
      language: 'English',
      proficiency: 'professional_working',
    });

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/languages');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      language: 'English',
      proficiency: 'professional_working',
    });
  });

  it('PATCHes and DELETEs by encoded id', async () => {
    const patchMock: FetchMock = vi.fn(async () => jsonResponse(200, LANGUAGE));
    vi.stubGlobal('fetch', patchMock);

    const { updateLanguage, deleteLanguage } = await import('@/api/language');
    await updateLanguage('lg1', { proficiency: 'native' });
    let [url, init] = lastCall(patchMock);
    expect(url).toBe('http://api.test/api/v1/profile/languages/lg1');
    expect(init.method).toBe('PATCH');

    const deleteMock: FetchMock = vi.fn(async () => jsonResponse(204, null));
    vi.stubGlobal('fetch', deleteMock);
    await deleteLanguage('lg1');
    [url, init] = lastCall(deleteMock);
    expect(url).toBe('http://api.test/api/v1/profile/languages/lg1');
    expect(init.method).toBe('DELETE');
  });
});

describe('cover image API', () => {
  it('GETs /profile/cover', async () => {
    const fetchMock: FetchMock = vi.fn(async () =>
      jsonResponse(200, {
        id: null,
        media_id: null,
        served_at: null,
        mime_type: null,
        size_bytes: null,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { fetchCoverImage } = await import('@/api/coverImage');
    await fetchCoverImage();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/profile/cover');
    expect(init.method).toBe('GET');
  });

  it('PUTs a media pointer, never bytes', async () => {
    const fetchMock: FetchMock = vi.fn(async () =>
      jsonResponse(200, {
        id: 'cv1',
        media_id: 'm1',
        served_at: '/api/v1/media/m1',
        mime_type: 'image/png',
        size_bytes: 1234,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { setCoverImage } = await import('@/api/coverImage');
    await setCoverImage({ media_id: 'm1' });

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/cover');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ media_id: 'm1' });
  });

  it('DELETEs to clear the pointer', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(204, null));
    vi.stubGlobal('fetch', fetchMock);

    const { removeCoverImage } = await import('@/api/coverImage');
    await removeCoverImage();

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/cover');
    expect(init.method).toBe('DELETE');
  });
});

describe('links API', () => {
  const LINK = {
    id: 'ln1',
    kind: 'github',
    label: 'My GitHub',
    url: 'https://github.com/you',
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
  };

  it('GETs /profile/links', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(200, [LINK]));
    vi.stubGlobal('fetch', fetchMock);

    const { fetchLinks } = await import('@/api/link');
    const result = await fetchLinks();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/profile/links');
    expect(init.method).toBe('GET');
    expect(result).toEqual([LINK]);
  });

  it('POSTs a link', async () => {
    const fetchMock: FetchMock = vi.fn(async () => jsonResponse(201, LINK));
    vi.stubGlobal('fetch', fetchMock);

    const { createLink } = await import('@/api/link');
    await createLink({ kind: 'github', label: 'My GitHub', url: 'https://github.com/you' });

    const [url, init] = lastCall(fetchMock);
    expect(url).toBe('http://api.test/api/v1/profile/links');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      kind: 'github',
      label: 'My GitHub',
      url: 'https://github.com/you',
    });
  });

  it('PATCHes and DELETEs by encoded id', async () => {
    const patchMock: FetchMock = vi.fn(async () => jsonResponse(200, LINK));
    vi.stubGlobal('fetch', patchMock);

    const { updateLink, deleteLink } = await import('@/api/link');
    await updateLink('ln1', { label: 'Renamed' });
    let [url, init] = lastCall(patchMock);
    expect(url).toBe('http://api.test/api/v1/profile/links/ln1');
    expect(init.method).toBe('PATCH');

    const deleteMock: FetchMock = vi.fn(async () => jsonResponse(204, null));
    vi.stubGlobal('fetch', deleteMock);
    await deleteLink('ln1');
    [url, init] = lastCall(deleteMock);
    expect(url).toBe('http://api.test/api/v1/profile/links/ln1');
    expect(init.method).toBe('DELETE');
  });
});

