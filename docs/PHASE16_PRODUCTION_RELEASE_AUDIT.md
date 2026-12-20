# PHASE 16 — PRODUCTION RELEASE AUDIT

**Date:** 2026-11-10  
**Repository:** https://github.com/aniket0098/mahaa.git  
**Branch:** main  
**Commit:** 47cfb85 (HEAD -> main, origin/main)

## 1. PROJECT AUDIT

### 1.1 Framework
- Expo SDK 57 (`package.json: "expo": "~57.0.25"`), React Native 0.86.3, Expo Router, TypeScript.

### 1.2 Android directory
- `c:\mahaa\android/` — prebuilt native project (CNG; debug APK builds successfully).

### 1.3 Application ID
- `com.mahajob.mobile` (`app.json: android.package`, `android/app/build.gradle: namespace`) — preserve.

### 1.4 Display name
- Currently `Mahaa` (`app.json: name`, `strings.xml: app_name`). Task requires `MAHAJOB`.

### 1.5 Version
- `versionName: 0.1.0`, `versionCode: 1`.

### 1.6 SDK versions
- Resolved via `rootProject.ext.*` in `android/app/build.gradle` (Expo-injected). Debug builds succeed.

### 1.7 Build configurations
- `release` buildType signs with `signingConfigs.debug` — misconfigured. No `signingConfigs.release` defined.

### 1.8 Signing
- Only `android/app/debug.keystore` exists. **No production keystore**.

### 1.9 API configuration
- `eas.json` production: `EXPO_PUBLIC_API_BASE_URL=https://mahaa-backend-docker.onrender.com/api/v1`
- Root `.env` (gitignored, local): `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8001/api/v1`
- Code default: `http://10.0.2.2:8000/api/v1` (emulator)
- Production URL only in `eas.json`; local release without env overrides uses emulator address.

### 1.10 Modules & navigation
- Role trees: `(candidate)`, `(employer)`, `(college)` — separate authenticated trees.
- Candidate tabs: home(implemented), jobs(not implemented), messages(implemented), learn(implemented), profile(implemented).
- Learn hub tabs: courses/lectures/saved/upload.
- `navConfig.ts` `implemented` flags drive route inventory test (`routeTree.test.ts`).
- Mobile test suite: 990/990 green (PHASE17-A); backend 134/134; message-service 61/61.

## 2. BLOCKERS

| # | Blocker |
|---|---------|
| 1 | No production signing keystore |
| 2 | Release signs with debug keystore |
| 3 | `usesCleartextTraffic="true"` + no network security config |
| 4 | Production API URL only in `eas.json`; default is emulator `10.0.2.2` |
| 5 | Display name `Mahaa` ≠ required `MAHAJOB` |
| 6 | No physical device — device install test unverified |

## 3. REMAINING ACTIONS (Steps 2–10)

- Generate release keystore (PHASE-16-only; flagged; outside git via `.gitignore`)
- Configure `signingConfigs.release` in `android/app/build.gradle`
- Change display name to `MAHAJOB` in `strings.xml` + `app.json`
- Add `res/xml/network_security_config.xml` (HTTPS-only, cleartext blocked)
- Set production API env so local release uses `https://mahaa-backend-docker.onrender.com/api/v1`
- Build signed release APK via `./gradlew assembleRelease`
- Verify APK: `apksigner verify --print-certs`, `aapt dump badging`, SHA-256 checksum, certificate fingerprint
- Confirm no dev API references in bundle
- Create `docs/PHASE16_PRODUCTION_RELEASE_REPORT.md`
- Git safety: commit source/config/docs only; never commit keystore/passwords/secrets