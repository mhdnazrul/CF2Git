# Architecture

## Overview

CF2Git is a Manifest V3 browser extension that bridges Codeforces solving activity with GitHub. It polls Codeforces for accepted submissions, extracts source code from Codeforces submission pages, and uploads it to a user-specified GitHub repository. Product branding is CF2Git; existing repository links retain their current URL.

The extension is built with TypeScript and React, bundled with Vite and the CRXJS plugin, and uses a Vercel OAuth broker for GitHub authentication.

---

## Folder Structure

```
CF2Git/
├── api/oauth/            # Vercel serverless functions — OAuth broker
├── docs/                 # Documentation
├── public/               # Static assets (icons, screenshots)
├── src/
│   ├── background/       # Service worker entry, scheduler, sync wiring, OAuth handler
│   ├── browser/          # Browser API abstraction layer
│   │   └── chrome/       # Chrome implementation of browser interfaces
│   ├── cfstats/          # Codeforces statistics fetcher (rating, rank, breakdown)
│   ├── codeforces/       # Codeforces API client, RSS feed parser, URL helpers
│   ├── content/          # Content scripts injected into Codeforces tabs
│   ├── github/           # GitHub REST API client, token management, file upload
│   ├── platform/         # Cross-browser API accessor (chrome vs browser)
│   ├── shared/           # Shared types, utilities, encoding, formatters
│   │   ├── types/        # TypeScript interfaces (browser, codeforces)
│   │   └── utils/        # Date, encoding, filename, language map helpers
│   ├── statistics/       # Streak calculation, weekly calendar computation
│   ├── storage/          # Settings persistence with schema versioning
│   ├── sync/             # Sync engine core — polling, dedup, retry, upload orchestration
│   └── ui/               # React popup application
│       ├── components/   # Reusable UI components
│       ├── contexts/     # React context (ApiContext)
│       ├── screens/      # Screen-level components
│       └── utils/        # UI utilities (error formatting, validation)
├── manifest.json           # Chrome MV3 manifest
├── manifest.firefox.json   # Firefox MV3 manifest
├── vite.config.ts          # Vite config (Chrome/Edge)
├── vite.config.firefox.ts  # Vite config (Firefox)
└── package.json
```

---

## Background Runtime

**File:** `src/background/background.ts`

The background runtime is configured per browser. Chrome/Edge use a service worker; Firefox 140+ uses module background scripts:

```
Chrome / Edge: "background": { "service_worker": "src/background/background.ts" }
Firefox 140+:  "background": { "scripts": ["src/background/background.ts"], "type": "module" }
```

### Responsibilities

| Responsibility | Implementation |
|----------------|---------------|
| **OAuth flow** | PKCE-based GitHub OAuth via `browserApi.identity.launchWebAuthFlow()` |
| **Message routing** | Listens for `OAUTH_START`, `OAUTH_STATUS`, `VALIDATE_REPO`, `FETCH_CF_STATS` from the popup |
| **Sync orchestration** | Starts the scheduler; delegates to `runSyncWorker` on each alarm tick |
| **Credential management** | Holds a `GithubCredentialStore` that reads/writes tokens from storage |

### Lifecycle

1. Extension loads → the browser starts the configured background runtime.
2. `startScheduler()` creates the persisted `codeforces-sync` alarm with `periodInMinutes: 1`; its legacy name is retained so upgrades reuse existing schedules.
3. On each alarm tick, `runSyncWorker()` is called — it wires together tab queries, API fetches, source extraction, and file upload.
4. The browser may suspend or terminate an idle MV3 background runtime; alarms or user messages wake it again.

### Message Protocol

| Message Type | Direction | Purpose |
|-------------|-----------|---------|
| `OAUTH_START` | Popup → SW | Initiates PKCE OAuth flow |
| `OAUTH_COMPLETE` | SW → Popup | Signals OAuth success |
| `OAUTH_STATUS` | Popup → SW | Checks if user is authenticated |
| `VALIDATE_REPO` | Popup → SW | Validates GitHub repository exists and user has push access |
| `FETCH_CF_STATS` | Popup → SW | Fetches Codeforces statistics (rating, rank, breakdown) |
| `SYNC_SUCCESS` | SW → Popup | Signals a new submission was synced |
| `TOKEN_EXPIRED` | SW → Popup | Signals the GitHub token is invalid |

---

## Browser Abstraction Layer

**Files:** `src/platform/browser.ts`, `src/browser/`

The abstraction layer isolates the rest of the extension from direct `chrome.*` API calls, enabling Firefox compatibility without code changes.

### Layer Architecture

```
src/platform/browser.ts
  └── browserApi — selects `browser` (Firefox) or `chrome` (Chrome/Edge) at runtime
      └── src/browser/chrome/adapter.ts
          ├── ChromeStorageService  → chrome.storage.local
          ├── ChromeTabsService     → chrome.tabs
          ├── ChromeScriptingService → chrome.scripting
          ├── ChromeRuntimeService  → chrome.runtime
          └── ChromeAlarmsService   → chrome.alarms
```

- `browserApi` is typed as `typeof chrome` — Chrome's type definitions from `@types/chrome` serve as the canonical API surface.
- Firefox implements the same API surface via its `browser` global.
- Each service class implements a TypeScript interface from `src/shared/types/browser.ts` (e.g., `TabsService`, `StorageService`).
- No domain module (sync, github, codeforces, statistics) imports from `browser/` directly; interfaces are injected.

### Cross-Browser Differences Handled

| API | Chrome | Firefox | Adapter Handling |
|-----|--------|---------|-----------------|
| Alarms | `chrome.alarms.get(name)` returns Promise | `browser.alarms.get(name)` returns Promise | Adapter normalizes the returned alarm |
| Redirect URI | `chrome-extension://<id>/oauth-callback` | `https://<uuid>.extensions.allizom.org/oauth-callback` | `browserApi.identity.getRedirectURL()` returns correct format per browser |
| Identity API | `chrome.identity.getRedirectURL()` | `browser.identity.getRedirectURL()` | Both work via `browserApi` |
| Storage session | `chrome.storage.session` | `browser.storage.session` | Firefox 140+ required |

---

## OAuth Flow

**Files:** `src/background/background.ts` (lines 54-142), `api/oauth/`

The extension uses the **Authorization Code Grant with PKCE (S256)** flow through a Vercel broker. The broker uses a short-lived cookie for the verifier; GitHub receives only a random broker nonce in `state`.

### Flow Diagram

```
Popup                    Service Worker                Vercel Broker              GitHub
  │                          │                             │                       │
  │──── OAUTH_START ────────►│                             │                       │
  │                          │                             │                       │
  │                          │── Generate PKCE params ──── │                       │
  │                          │   code_verifier (random)    │                       │
  │                          │   code_challenge = SHA256   │                       │
  │                          │   state (CSRF token)        │                       │
  │                          │                             │                       │
  │                          │── Store verifier + state ───│                       │
  │                          │                             │                       │
  │                          │── authorize + verifier ────►│                       │
  │                          │                             │── Set HttpOnly cookie │
  │                          │                             │── state=nonce, S256 ──►│
  │                          │                             │◄──── login page ──────│
  │                          │                             │                       │
  │                          │                             │◄── code + nonce ──────│
  │                          │                             │── exchange using ────►│
  │                          │                             │   cookie verifier     │
  │                          │                             │◄──── access token ────│
  │                          │                             │                       │
  │                          │◄── redirect(token, ext state)│                      │
  │                          │                             │                       │
  │                          │── Verify CSRF state ────────│                       │
  │                          │── Save token to storage ────│                       │
  │                          │                             │                       │
  │◄── OAUTH_COMPLETE ──────│                             │                       │
```

### Security Measures

| Measure | Implementation |
|---------|---------------|
| PKCE S256 | The extension computes the challenge; the broker validates it against the verifier before redirecting to GitHub |
| CSRF state | The broker sends a random nonce through GitHub; the extension separately verifies its random state |
| Redirect URI validation | Strict regex whitelist in `api/oauth/_utils.ts` — Chrome, Edge, Firefox patterns |
| Verifier protection | The verifier is stored in a Secure, HttpOnly, SameSite cookie on the broker host for at most 10 minutes; it is not put in GitHub-visible state |
| Token handling | The broker receives the token during code exchange, redirects it to the extension, and does not persist it |
| Session-scoped state | Extension `code_verifier` and `state` are removed in `finally`; callback clears the broker cookie |

---

## Sync Engine

**File:** `src/sync/index.ts`

The sync engine is the core orchestration layer that polls Codeforces, processes new submissions, and uploads to GitHub.

### Sync Cycle

1. **Scheduler** (`src/background/scheduler.ts`) fires the persisted `codeforces-sync` alarm every 60 seconds (the name is retained for upgrade compatibility).
2. **Guard checks** — if a sync is already running or the engine is in backoff, the tick is skipped.
3. **Streak break check** — if the last accepted submission is older than 1 day, the streak resets to 0.
4. **Credential check** — if no GitHub token, repo, or CF handle is configured, the sync aborts.
5. **Tab discovery** — queries completed `*://codeforces.com/*` tabs for an authenticated CF session.
6. **Dual-tier fetch** — fetches submissions via Tier 1 (API) or Tier 2 (RSS/Atom fallback).
7. **Source extraction** — opens temporary tabs for up to five new accepted submissions per cycle, polling each page for up to 30 seconds; the cycle stops on the first extraction failure.
8. **File upload** — uploads source to GitHub via PUT `/repos/{owner}/{repo}/contents/{path}`.
9. **Streak update** — computes and persists new streak values.
10. **Rate limiting** — 2500ms delay between uploads; capped exponential backoff on Codeforces blocks, source extraction failures, or fetch/sync failures.

### Dual-Tier Submission Fetching

```
Tier 1 (Official API)
  └── Inject fetchSubmissions() into a completed codeforces.com tab
  └── Uses tab's session cookies (bypasses Cloudflare)
  └── Calls user.status API for the latest 30 submissions
  └── On success → return submissions (including a valid empty result)
  └── On unavailable/restricted tab or ordinary fetch failure → fall to Tier 2
  └── On HTTP 403/429 or Cloudflare challenge → activate backoff and skip Tier 2

Tier 2 (RSS Feed)
  └── Tries /rss/submissions/user/{handle}, then /atom/user/{handle}/submissions
  └── Returns metadata (contest ID, problem index, verdict, language)
  └── HTTP 403/429 or Cloudflare challenge activates backoff; both tiers failing also activates backoff
```

Source extraction is a separate step: a temporary submission tab is opened even when the RSS tier supplied the submission metadata.

### Retry Engine

| Parameter | Value |
|-----------|-------|
| Max consecutive failures | 8 |
| Backoff base | 30 seconds |
| Backoff cap | 16 minutes |
| Backoff multiplier | 2x per failure (30s, 60s, 120s, ...) |
| New source tabs per cycle | At most 5, opened sequentially |

---

## Storage Layer

**File:** `src/storage/index.ts`

The storage module provides typed CRUD operations over `chrome.storage.local` with schema versioning for forward compatibility.

### Schema

```typescript
interface AppSettings {
  githubToken: string;
  githubUsername: string;
  githubRepo: string;
  useSubdirectory: boolean;
  subdirectoryName: string;
  currentStreak: number;
  bestStreak: number;
  lastAcceptedDate: string | null;
  codeforcesHandle: string;
  syncedSubmissions: string[];
  solvedDays: string[];
}
```

- **Schema version:** 1 (current).
- **Migration:** On read, if the stored version is less than `SCHEMA_VERSION`, the schema version is updated. No data transformation is needed for version 1.
- **Session storage** is used separately for OAuth ephemeral data (`oauthVerifier`, `oauthState`).
- **No encryption at rest** — standard for extension storage (only accessible by the extension's origin).

---

## UI Architecture

**Files:** `src/ui/`

The popup is a React application mounted in `index.html`. It communicates with the service worker via `browserApi.runtime.sendMessage`.

### Component Tree

```
<App> (src/App.tsx)
  └── <ApiProvider> (src/ui/contexts/ApiContext.tsx)
      └── <AppUI> (src/ui/App.tsx)
          ├── [onboarding flow]
          │   ├── <WelcomeScreen>
          │   ├── <GithubAuthScreen>
          │   ├── <CodeforcesAuthScreen>
          │   └── <RepositorySetupScreen>
          ├── [authenticated]
          │   ├── <DashboardScreen>
          │   └── <SettingsScreen>
          └── Shared components
              ├── <Button>, <Card>, <Input>
              ├── <Header>, <Footer>
              └── <ErrorBoundary>
```

### State Management

- `ApiProvider` (React Context) holds all application state: settings, stats, Codeforces stats, loading states.
- Settings are read from `chrome.storage.local` via `createStore()` on mount.
- Real-time updates from the service worker (`SYNC_SUCCESS`, `TOKEN_EXPIRED`, `OAUTH_COMPLETE`) are received via `browserApi.runtime.onMessage` and refresh the store.
- Codeforces statistics are fetched on demand via `FETCH_CF_STATS` message and cached with a 10-minute TTL.

### Screens

| Screen | File | Purpose |
|--------|------|---------|
| Welcome | `screens/WelcomeScreen.tsx` | Onboarding entry point |
| GitHub Auth | `screens/GithubAuthScreen.tsx` | GitHub OAuth initiation with error handling |
| Codeforces Auth | `screens/CodeforcesAuthScreen.tsx` | CF handle input with optional DOM detection |
| Repository Setup | `screens/RepositorySetupScreen.tsx` | Repository URL with debounced validation |
| Dashboard | `screens/DashboardScreen.tsx` | Streak display, weekly calendar, CF stats |
| Settings | `screens/SettingsScreen.tsx` | Repository, subdirectory, data reset |

---

## Browser Compatibility

| Feature | Chrome | Edge | Firefox |
|---------|--------|------|---------|
| Minimum version | 102 | 102 | 140 |
| Manifest version | MV3 | MV3 | MV3 |
| Background runtime | Service worker | Service worker | Module background scripts |
| Storage session | `chrome.storage.session` | `chrome.storage.session` | `browser.storage.session` |
| Identity API | `chrome.identity` | `chrome.identity` | `browser.identity` |
| Scripting API | `chrome.scripting` | `chrome.scripting` | `browser.scripting` |
| Extension ID | Derived from RSA key in manifest | Derived from RSA key | Explicit `gecko.id` in manifest |
| Redirect URI format | `chrome-extension://<id>/...` | `chrome-extension://<id>/...` (same as Chrome) | `https://<uuid>.extensions.allizom.org/...` |

Firefox requires `browser_specific_settings.gecko.strict_min_version: "140.0"` and an explicit ID in the manifest. The Firefox ID is intentionally distinct from the Chrome public key.

---

## Data Flow

```
Codeforces Tab
    │
    ▼
Content Script (src/content/tier1Fetcher.ts)
    │  └── fetch() with credentials: "include" → Codeforces API
    │
    ▼
Service Worker (src/background/)
    │  ├── tier1Fetcher.ts — receives fetched submissions
    │  ├── sourceExtractor.ts — opens temp tab, extracts DOM source
    │  └── syncWorker.ts — wires everything together
    │
    ▼
Sync Engine (src/sync/index.ts)
    │  ├── Filters accepted submissions
    │  ├── Deduplicates against syncedSubmissions[]
    │  ├── Generates file path (problemId_name.ext)
    │  └── Calls upload
    │
    ▼
GitHub Handler (src/github/index.ts)
    │  └── PUT /repos/{owner}/{repo}/contents/{path}
    │       Authorization: Bearer {token}
    │
    ▼
User's GitHub Repository
```

### File Path Generation

Source files are saved as `{problemId}_{problemName}.{extension}`. If a subdirectory is configured (e.g., `solutions/`), the path becomes `solutions/{problemId}_{problemName}.{extension}`.

The language map (`src/shared/utils/languageMap.ts`) maps Codeforces language names to file extensions. Unrecognized languages fall back to `.txt`.

---

## Extension Lifecycle

### Installation

1. Extension is loaded as an unpacked extension.
2. Service worker starts and calls `startScheduler()`.
3. User opens the popup → onboarding wizard guides through OAuth, CF handle, repo setup.
4. After onboarding, the alarm fires every 60 seconds → sync begins.

### Runtime

- Service worker processes alarm events and user messages.
- Popup opens on toolbar click → reads settings from storage → renders dashboard.
- Content scripts are injected on demand (via `chrome.scripting.executeScript`), not declaratively.

### Uninstallation

- `chrome.extensions` → Remove → all extension storage (`local`, `session`) is deleted.
- GitHub token is invalidated on the user's GitHub settings page (not automatic).

---

## Key Design Decisions

1. **Dual-tier fetching** — Tier 1 uses the authenticated CF tab session to bypass Cloudflare. Tier 2 (RSS) is a read-only fallback that provides metadata but no source code.
2. **OAuth broker** — The Vercel functions use a short-lived browser cookie for PKCE flow state, receive the access token transiently during code exchange, and do not persist it.
3. **Browser abstraction layer** — All `chrome.*` calls go through typed interfaces. Adding a new browser requires only implementing the interface.
4. **Schema versioning** — Storage reads include a version check, enabling non-breaking migrations in future updates.
5. **Exponential backoff** — The sync engine progressively backs off on repeated failures (2x up to 16 minutes), preventing hammering APIs when offline or rate-limited.
6. **No declarative content scripts** — Scripts are injected imperatively via `scripting.executeScript` to minimize the persistent permission surface.
