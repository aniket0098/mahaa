# MAHAJOB — Security and Privacy Audit (Part 1)

## 1. Authentication Security

### 1.1 Token Storage
- **Storage**: `expo-secure-store` (async)
- **Threat model**: If storage is compromised, attacker gains full account access
- **Mitigation**: Token is read at connect time for realtime socket; not held persistently in memory
- **Session validation**: `GET /auth/me` on mount validates session; 401 clears token immediately

### 1.2 Session Management
- **State machine**: `loading -> authenticated | unauthenticated | forbidden`
- **401 handling**: Genuine main-API 401 clears token and demotes session
- **Transient failure**: Network error, timeout, 5xx preserves token and holds `loading`
- **Realtime socket**: Uses stored token at connect time; cleared on sign-out via `disconnectForLogout()`

### 1.3 Role-Based Security
- **Candidate vs Employer**: Separate authenticated trees (`(candidate)`, `(employer)`)
- **Cross-role bounce**: `RoleGuard.tsx` physically prevents candidate from reaching employer screens

## 2. Privacy Controls

### 2.1 Profile Visibility
| Field | Values | Description |
|---|---|---|
| `profile_visibility` | `public` | Anyone can view profile |
| | `private` | Only viewer can view own profile |
| | `connections_only` | Connections can view profile |
| `discoverable` | `true` | Profile appears in search results |

## 3. API Security

### 3.1 Error Handling
- **All errors** go through `ApiError` class with `status`, `code`, `message`, `details`, `requestId`
- **401 from session-owned client** → clear token + notify auth provider (main app out)
- **401 from non-owning client** → throw as regular error (no session impact)
- **422 validation errors** → field errors stripped of `body.` prefix before rendering
- **409 conflicts** → server state wins; invalidation triggered; user sees "already handled" message


## 4. Real-Time Security

### 4.1 WebSocket Connection
- **Token**: Read from `tokenStorage` at connect time (not held persistently)
- **Deduplication**: Event IDs remembered in bounded set (limit: 256)
- **Malformed frames**: Dropped, never tear down connection
- **Ping/pong**: Heartbeat; reply sent but not treated as event

### 4.2 Event Security

## 5. Known Security Considerations

| Area | Consideration | Status |
|---|---|---|
| Cross-role navigation | Candidate → employer physically blocked by role group | FULLY IMPLEMENTED |
| Push notification unregister | Best-effort with 2s timeout; failure swallowed | FULLY IMPLEMENTED |
| Anti-enumeration | Delete/edit messages return 404 for non-author (matching deleteMessage) | FULLY IMPLEMENTED |
| Message anti-enumeration | Non-member gets 403 for conversation access (intentional indistinguishability) | FULLY IMPLEMENTED |
| Media authentication | `GET /media/{id}` bytes only to authenticated caller; no unsigned variant | FULLY IMPLEMENTED |
| Device configuration | `needsDeviceConfiguration` flag prevents silent failure on wrong host address | FULLY IMPLEMENTED |
| Password rules | Backend-parity validation via `passwordRules.ts` test | VERIFIED |
| No mock data | All production functionality uses real API data | VERIFIED |
| Persistent errors | Shown in banners/inline, not transient toasts | VERIFIED |
| Session timeout | Handled via token expiry in secure store; re-auth required | VERIFIED |

## 5. Security Checklist (Future Features)
- [ ] OAuth 2.0 / OpenID Connect for social login (currently email/password only)
- [ ] Rate limiting on auth endpoints (currently backend-governed)
- [ ] Session fixation prevention (token rotation on login)
- [ ] CSP headers for web build
- [ ] Secure cookie flags (Expo manages secure store, not cookies)
- [ ] Input sanitization on all API payloads (backend responsibility)
- [ ] XSS prevention in UI (use semantic HTML, sanitize any user-rendered content)
- [ ] CSRF protection (Expo/RN apps typically not vulnerable due to no cookie-based auth)
- **No business interpretation** in client — payload is id + author + timestamp
- **Cache invalidation** only — REST remains source of truth for data
- **No token, room URL or media data** crosses the bridge — tokens minted on demand

### 4.3 Reconnect Safety
- **Catch-up on reconnect**: Messaging + notification + content queries marked stale
- **No durable event log**: Phase 1 has no replayable log — offline content lost unless REST refetched
- **App state watch**: Socket suspends on background; reconnects on foreground active state
### 3.2 Error Code Vocabulary
Codes mirror backend (`API_ERROR_CODES` in `src/api/errors.ts`):
- `bad_request`, `validation_error`, `not_authenticated`, `invalid_credentials`
- `forbidden`, `not_found`, `conflict`, `unprocessable`
- `rate_limited`, `service_unavailable`, `internal_error`
- Client-side: `network_error`, `timeout`, `aborted`, `invalid_response`

### 3.3 Request Validation
- **Bearer token** attached by default (except login/signup/health)
- **Content-Type**: `application/json` for JSON bodies; `multipart/form-data` not used
- **Raw body uploads** for media — no `fetch`-based uploads (no upload progress possible)
- **AbortController + timeout** on every request (15s default)
| | `false` | Profile does not appear in search |
| `allow_messages` | `true` | Others can message via connections |
| | `false` | Messaging disabled |
| `show_email` | `true` | Email visible (per visibility setting) |
| | `false` | Email hidden |
| `show_phone` | `true` | Phone visible (per visibility setting) |
| | `false` | Phone hidden |

### 2.2 Data Minimization
- **Unread notification count**: Server-derived only; client never tallies own inbox
- **Profile completeness**: Server-derived from `GET /profile/completeness`; never computed on client
- **Avatar**: Read via authenticated source; initials fallback if no photo

### 2.3 Device Configuration
- **`needsDeviceConfiguration`**: Flag raised when API base URL cannot exist on hardware
- **Emulator**: Uses `10.0.2.2` (emulator alias for host machine)
- **Physical Android**: Gets LAN address via `EXPO_PUBLIC_API_BASE_URL_LAN`
- **Web**: Uses `localhost`
- **iOS**: Uses `localhost` (shared host loopback)
- **Risk**: Using emulator address on physical device → all requests fail silently
- **College tree**: Separate `(college)` group with its own routes
- **Public routes**: `/`, `/login`, `/signup`, `/reset-password`, `/boot`, `/onboarding`, `/onboarding-complete`

### 1.4 Password Rules (Parity with Backend)
- **Min**: 8 characters
- **Max**: 128 characters
- **Must contain**: ≥1 letter, ≥1 digit
- **Enforcement**: Backend `apps/api/app/schemas/auth.py`; tested in `src/lib/passwordRules.ts`
- **Client-side**: Rules also mirrored in passwordRules test