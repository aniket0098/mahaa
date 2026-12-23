# MAHAJOB — Existing Error Register

This document captures all known errors, warnings, and issues discovered during the audit.

## TypeScript Compilation Errors

| File | Line | Error | Category |
|---|---|---|---|
| `src/features/feed/usePostComments.ts` | 46 | `TS1127: Invalid character` / `TS1131: Property or signature expected` / `TS1109: Expression expected` | Syntax error in type definition — likely corrupted or misplaced `CommentForm` interface |
| `src/features/feed/usePostComments.ts` | 49 | `TS1109: Expression expected` (x3) | Missing type closure or premature end of interface |
| `src/features/feed/usePostComments.ts` | 53 | `TS1109: Expression expected` | Same as above |
| `src/features/feed/usePostComments.ts` | 55 | `TS1109: Expression expected` | Same as above |
| `src/features/feed/usePostComments.ts` | 58 | `TS1128: Declaration or statement expected` | Extra closing brace or misplaced code |
| `src/features/feed/usePostComments.ts` | 188 | `TS1005: ';' expected` | Missing semicolon in ternary or assignment |
| `src/features/feed/usePostComments.ts` | 189 | `TS1005: ';' expected` | Same |
| `src/features/feed/usePostComments.ts` | 191 | `TS1005: ';' expected` | Same |
| `src/features/feed/usePostComments.ts` | 192 | `TS1005: ';' expected` | Same |
| `src/features/feed/usePostComments.ts` | 199 | `TS1109: Expression expected` / `TS1128: Declaration or statement expected` (x4) | Parser failure — likely missing closing `)` or `}` |
| `src/features/feed/usePostComments.ts` | 224 | `TS1135: Argument expression expected` | Issue with `useCallback` second argument |
| `src/features/feed/usePostComments.ts` | 242 | `TS1128: Declaration or statement expected` | Extra closing brace |

**Root Cause**: The `CommentForm` interface in `usePostComments.ts` at line 46 has a type definition problem. The interface appears to have invalid syntax that prevents TypeScript from parsing it. This needs to be fixed by reviewing the interface definition and ensuring proper type syntax.

## Test Errors & Warnings

| Test File | Result | Notes |
|---|---|---|
| `src/api/integration.flows.test.ts` | 0/15 skipped | Requires running backend at `http://127.0.0.1:8000/api/v1` |
| `src/api/integration.test.ts` | 44 skipped | Same — needs backend |
| Most unit tests | 1223 passed | All pass without backend |

## Known Warnings (Non-Blocking)

| Area | Warning | Impact |
|---|---|---|
| Employer many routes | 7 routes `implemented: false` | StageScreen notices — honest, not broken |
| Jobs tab (`/jobs`) | `implemented: false` | StageScreen — backend routes exist, no mobile caller |
| Innovation Lab (`/innovation-lab`) | `implemented: false` | StageScreen |
| Message section in employer/college trees | `StageScreen` | No mobile caller yet |
| Some detail routes | `implemented: false` | Awaiting backend implementation |

## API Contract Issues

| Endpoint | Issue | Severity |
|---|---|---|
| `POST /stories` (mobile create) | Existed on server with "no mobile caller" for entire Phase 12; now has `createStory` in `src/api/stories.ts` but `implemented: true` with note about optimistic rendering | Fixed in Phase 12 |
| `GET /profile/completeness` | Server-derived; client must not compute percentage | Design requirement — verified |
| Employer `POST /conversations` | Backend exists but no mobile caller | Gap — employer messages is StageScreen |
| College detail routes beyond `/settings` | Only `/college/settings` implemented | Gap — remaining routes are StageScreen |

## UI/UX Errors

| Issue | Location | Impact |
|---|---|---|
| `usePostComments.ts` type crash | Prevents typecheck from passing | Blocks CI/TypeScript pipeline |
| Buttons that appear functional but do nothing | Not observed in current codebase | — |
| Mock data in production | Not observed | — |
| Broken navigation routes | `routeTree.test.ts` would catch — all declared routes have screen files | — |

---

*Register generated during Phase 1 audit. Last updated: 12/23/2026.*