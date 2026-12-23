# PHASE 32 — SECURITY AND PRIVACY AUDIT

## Overview

Investigation of security and privacy weaknesses in the MAHAJOB application.

### Authentication Security

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| Password rules parity with backend | High | Client-side password rules in src/lib/passwordRules.ts must stay in parity with apps/api/app/schemas/auth.py (min 8, max 128, ≥1 letter, ≥1 digit) | Ensure client-side validation matches server-side schema exactly |
| Password confirmation UX | Medium | Account deletion and password change require `current_password` confirmation, but the UI may not clearly communicate this requirement | Add UI hints explaining why password confirmation is required |
| Session timeout | Medium | No explicit session timeout; token persists in secure storage until explicit logout | Consider adding session expiry with graceful re-authentication |
| Token storage | Low | Tokens stored in expo-secure-store, which is appropriate for mobile | No change needed; expo-secure-store is the correct approach |

### Authorization

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| Ownerless comment deletion | High | DELETE /posts/{id}/comments/{commentId} not implemented in API; frontend CommentsSheet disables delete for pending comments but this is a UI gate, not server-enforced | Implement server-side ownership check on comment deletion endpoint |
| Post edit ownership | High | PATCH /posts/{id} allows editing any post if route is accessible; no explicit ownership check visible in API | Add server-side ownership verification: post author must match JWT identity |
| Connection removal ownership | Medium | DELETE /connections/{id} says "Either participant may do this" — verify server enforces this correctly | Ensure server checks that caller is either the sender or receiver of the connection |
| Privacy boundary bypass | High | PublicProfile type strips restricted fields, but must verify no private data leaks through any code path | Audit all public profile rendering to ensure visibility settings are enforced |

### Public/Private Profile Visibility

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| PublicProfile field filtering | Medium | PublicProfile interface includes fields like email, phone that are conditional on visibility settings | Ensure app never renders email/phone when visibility is not 'public' |
| discoverable flag enforcement | Medium | User search via /users/lookup should respect the discoverable privacy setting | Add server-side filtering on lookup results based on viewer's relationship |
| show_email/show_phone flags | Medium | PublicProfile conditionally includes email/phone based on these flags | Verify UI never displays these when visibility ≠ 'public' |

### Post/Comment Permissions

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| Comment author identity | Low | Comments attribute to bearer token; client cannot post as another user (no author field sent) | This is correct by design; no fix needed |
| Like/Unlike race condition | Low | Like/unlike are idempotent server-side; double-tap not an error | This is correctly implemented; no fix needed |
| Post author identification | Low | FeedAuthor.isSelf determines owner controls; derived from JWT | Verify server correctly sets is_self for each post/author pair |

### User Data Exposure

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| Email exposure in search | Medium | checkUsername returns UsernameAvailability with username and available flag; email not exposed | This is correct; email should not be discoverable via username lookup |
| Phone exposure | Medium | Phone field in Me/Principal is nullable but could appear in some contexts | Ensure phone is never included in public profile or search results |
| Avatar URL security | Low | Avatar images served via authenticated API (GET /media/{id}) with bearer token | This is correct; no change needed |

### API Input Validation

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| Missing validation on create endpoints | Medium | FastAPI endpoints should have server-side validation; verify no raw data passes through | Ensure all endpoints use Pydantic models with proper validation |
| Category field in posts | Medium | Post category must be supplied; composer falls back to 'community' if omitted | This is correct; no change needed |
| Media type validation | Medium | Server rejects MIME type mismatches; client must send correct kind | Verify composer sends correct MediaKind for each media type |

### Environment Configuration

| Issue | Severity | Description | Remediation |
|-------|----------|-------------|-------------|
| API base URL on physical devices | Critical | env.needsDeviceConfiguration message: "Set EXPO_PUBLIC_API_BASE_URL in .env to this computer's LAN address" | Document this requirement; ensure CI/CD sets this variable |
| Exposed environment variables | Medium | Check .env files are not committed to version control | Add .env to .gitignore if not already present |

### Summary

- **Critical:** API base URL configuration for physical devices
- **High:** Password rule parity, comment ownership, public profile filtering
- **Medium:** Session management, privacy flag enforcement, input validation
- **Low:** Avatar security, race conditions (already handled)

---

**Note:** This audit does not perform destructive security testing against production. All findings are based on code inspection and architecture review.