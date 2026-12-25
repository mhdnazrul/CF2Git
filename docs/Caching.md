# Caching Strategy

CF2Git uses client-side caching to reduce API calls and improve performance. This document describes the caching behavior across the system.

## Codeforces Statistics Cache

### What Is Cached

Codeforces verdict totals, unique solved problems, acceptance rate, current/max rating, and current/max rank.

### Cache Configuration

| Parameter | Value |
|-----------|-------|
| **TTL** | 10 minutes |
| **Storage** | `browserApi.storage.local`; concurrent requests are coalesced in memory |
| **Invalidation** | 10-minute expiration or Reset All |

### How It Works

1. When the dashboard loads, the popup sends a `FETCH_CF_STATS` message to the service worker.
2. The service worker checks if cached stats exist and are still valid (within 10-minute TTL).
3. If cached and valid → returns cached data.
4. If not cached or expired → fetches from Codeforces API, caches the result, returns it.
5. Failed requests use stale cached stats for the same handle when available.

### Cache Invalidation

- **Time-based:** Stats expire after 10 minutes.
- **Reset All:** Clears the cache while preserving the saved theme preference.
- **Service-worker restart:** Does not clear the persisted cache.
- **Theme default:** Dark mode is used when no valid `cf2gitTheme` preference is saved; Reset All preserves a valid saved theme.

## Sync State

The sync engine persists state to `chrome.storage.local` after every cycle:

| Data | Purpose | Persistence |
|------|---------|-------------|
| `syncedSubmissions` | Deduplication — prevents re-syncing | Permanent |
| `currentStreak` | Streak display | Permanent |
| `bestStreak` | Streak display | Permanent |
| `solvedDays` | Calendar computation | Permanent |
| `lastAcceptedDate` | Streak calculation | Permanent |
| Sync retry state | Cooldown across service-worker restarts | `browserApi.storage.local`, separate from `AppSettings` |

This state persists across browser restarts and service worker terminations.
Reset All clears the retry state so a fresh setup is not held by an old cooldown.

## API Throttling

### Codeforces API

- The extension polls `user.status` every **60 seconds**.
- The sync engine uses exponential backoff (30 seconds up to 16 minutes) for Codeforces 403/429 or Cloudflare blocks, source extraction failures, and failed submission fetches.

### GitHub API

- The GitHub module implements **rate-limit awareness** via timeouts and retry.
- GET requests (file existence checks) time out after **10 seconds**.
- PUT requests (file uploads) time out after **30 seconds**.
- Transient network and server errors are retried up to 4 attempts with backoff. Rate-limit waits are bounded; longer waits defer to a later sync cycle.
- If the token is expired or revoked, a `TOKEN_EXPIRED` message is sent to the popup.

## No Server-Side Caching

The extension does not use any server-side caching:

- The Vercel OAuth broker does not persist tokens or user data; OAuth verifier metadata is held only in a short-lived browser cookie.
- Codeforces API responses are cached only on the client side.
- No CDN, Redis, or database is used.

## Browser Cache

The extension relies on the browser's standard HTTP cache for:

- Static assets (icons, manifest).
- Built JavaScript/CSS bundles (via Vite's content hashing).

The extension does not implement any custom HTTP caching for API responses.
