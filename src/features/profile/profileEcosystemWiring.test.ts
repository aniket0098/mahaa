/**
 * Stage 37D wiring — the profile-ecosystem screens and their contracts.
 *
 * `vitest` runs in Node, so these screens cannot be rendered here. The
 * guarantees worth protecting are about *wiring*, and each is something a later
 * edit could break while the screen still looked right:
 *
 *  - every new section screen goes through the shared `SectionEditor`, which is
 *    what gives a headerless detail route its back control and its
 *    add/edit/delete behaviour;
 *  - the awards screen never sends or renders a client-chosen verification
 *    status — a `verified` badge appears only for a server-granted status;
 *  - the links screen validates http(s) before submitting, so a `javascript:`
 *    URL cannot be stored;
 *  - every new route is declared in `navConfig.ts` (asserted in both directions
 *    by `routeTree.test.ts`).
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { CANDIDATE_DETAIL_ROUTES } from '@/config/navConfig';

const here = dirname(fileURLToPath(import.meta.url));
const screenDir = join(here, '..', '..', 'app', '(candidate)', 'profile');
const readScreen = (name: string) => readFileSync(join(screenDir, `${name}.tsx`), 'utf8');

describe('new section screens reuse the shared editor', () => {
  for (const screen of ['awards', 'languages', 'links']) {
    it(`${screen}.tsx drives SectionEditor`, () => {
      const source = readScreen(screen);
      // The shared shell is what supplies the back control a headerless detail
      // route would otherwise lack, plus the add/edit/delete wiring.
      expect(source).toContain("from '@/features/profile/SectionEditor'");
      expect(source).toContain('<SectionEditor');
    });
  }

  it('awards.tsx binds the award API', () => {
    const source = readScreen('awards');
    expect(source).toContain("from '@/api/award'");
    expect(source).toContain('createAward');
    expect(source).toContain('updateAward');
    expect(source).toContain('deleteAward');
  });

  it('languages.tsx binds the language API', () => {
    const source = readScreen('languages');
    expect(source).toContain("from '@/api/language'");
    expect(source).toContain('createLanguage');
    expect(source).toContain('updateLanguage');
    expect(source).toContain('deleteLanguage');
  });

  it('links.tsx binds the link API', () => {
    const source = readScreen('links');
    expect(source).toContain("from '@/api/link'");
    expect(source).toContain('createLink');
    expect(source).toContain('updateLink');
    expect(source).toContain('deleteLink');
  });
});

describe('no fabricated verification', () => {
  it('awards.tsx renders a verified badge only for a server status', () => {
    const source = readScreen('awards');
    // The badge is gated on the server's own string. A pending or unverified
    // award must not render a check, and the form must never choose the status.
    expect(source).toContain("verification_status === 'verified'");
    expect(source).not.toMatch(/verification_status\s*[:=]\s*['"]verified['"]/);
    // The create/update payloads carry no verification_status at all.
    expect(source).not.toContain('verification_status:');
  });
});

describe('external links are validated before they can be opened', () => {
  it('links.tsx accepts only http(s)', () => {
    const source = readScreen('links');
    expect(source).toContain('/^https?:\\/\\//i');
    expect(source).toMatch(/isValidHttpUrl/);
  });
});

describe('every new route is declared', () => {
  const declared = new Set(CANDIDATE_DETAIL_ROUTES.map((route) => route.path));
  for (const path of ['/profile/awards', '/profile/languages', '/profile/links']) {
    it(`${path} is in the inventory`, () => {
      expect(declared.has(path)).toBe(true);
    });
  }
});
