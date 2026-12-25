# Sync Engine

The `src/sync/` module coordinates submission processing and GitHub uploads. The background worker handles tab discovery, Codeforces API/RSS requests, and source extraction.

## Module Structure

```
src/sync/
└── index.ts          # Sync engine, retry state, and upload orchestration
```

## Sync Cycle

The sync cycle is triggered every **60 seconds** by Chrome Alarms:

```
1. Alarm fires
2. Skip if another sync is running or the fetch backoff is active
3. Load settings and check for a broken streak
4. Fetch submissions using Tier 1 (a completed Codeforces tab) or Tier 2 (RSS/Atom)
5. Filter accepted submissions and deduplicate by string submission ID
6. For up to five new accepted submissions per cycle:
   - Open an inactive submission tab and poll for source code (up to 30 seconds)
   - Determine the file path and Base64-encode source code
   - Check if the file exists on GitHub (GET), then upload it (PUT)
   - On success, save the synced ID and streak fields together
   - Stop the cycle after the first source extraction failure
7. Broadcast SYNC_SUCCESS after state is saved
```

## Key Components

### Submission Filtering

```ts
const isAccepted = submission.verdict === "OK";
const isAlreadySynced = syncedSubmissions.has(String(submission.id));
const shouldSync = isAccepted && !isAlreadySynced;
```

Only submissions with verdict `"OK"` (Accepted) are synced. Submissions with other verdicts (WA, TLE, RTE, etc.) are ignored.

### Deduplication

Synced submission IDs are stored in the `syncedSubmissions` set in settings:

```ts
interface AppSettings {
  syncedSubmissions: string[];  // submission IDs
}
```

The sync engine uses a `Set<string>` for lookup. A submission is marked synced only after its upload succeeds and the combined sync/streak state write succeeds.

### File Path Generation

Files are uploaded to GitHub with paths in the format:

```
[subdirectory/]{contestId}{problemIndex}_{sanitizedProblemName}.{ext}
```

The path is constructed in `processSubmissions()` by combining:
- `settings.subdirectoryName` (optional, user-configured).
- `contestId` and problem index from the submission data.
- A sanitized problem name.
- File extension from the language map.

### Upload Flow

For each submission to sync:

1. **Fetch source code** — by opening the submission page in an inactive tab and polling its DOM.
2. **Check file existence** — `GET /repos/{owner}/{repo}/contents/{path}` (10s timeout).
3. **Upload file** — `PUT /repos/{owner}/{repo}/contents/{path}` (30s timeout).
4. **Update sync state** — Add submission ID to `syncedSubmissions`.

## Retry Engine

The sync engine uses an in-memory backoff for Codeforces blocks and repeated sync failures:

```ts
const retry = createRetryEngine();
```

### Retry Configuration

| Parameter | Value |
|-----------|-------|
| Maximum consecutive failures | 8 |
| Initial delay | 30 seconds |
| Backoff factor | 2x |
| Maximum delay | 16 minutes |
| What triggers backoff | Codeforces HTTP 403/429 or Cloudflare challenge, source extraction failure, both fetch tiers failing, or the sync loop throwing |

The backoff state is stored under a separate `cf2gitSyncRetryState` key in `browserApi.storage.local`, outside `AppSettings`, and is restored before each sync. Reset All clears it along with other extension data. If storage reads or writes fail, the active worker falls back to its in-memory state and logs the failure.

### Retry Behavior

- **Source extraction failure** — the submission remains unsynced, the current cycle stops, and the next attempt waits for the backoff.
- **Per-cycle source cap** — at most five new submissions are opened in temporary tabs per cycle; remaining submissions are eligible on later cycles.
- **GitHub upload failure** — the submission remains unsynced; the GitHub client retries transient fetch/5xx errors internally.
- **Empty valid feed** — treated as a successful fetch, so it does not increase backoff.

## Concurrency

The sync engine uses a module-level `isSyncing` boolean flag to prevent concurrent sync cycles:

```ts
let isSyncing = false;

// In the sync worker:
if (isSyncing) return;
isSyncing = true;
try {
  // ... sync logic ...
} finally {
  isSyncing = false;
}
```

If a sync cycle is already running when the next alarm fires, the second cycle is skipped. The next alarm tick will attempt again.

**Note:** This flag is not persisted. If the service worker is terminated (MV3 idle timeout) during a sync cycle, the flag resets to `false` when the worker restarts.

## Sync State

The following state is persisted in `chrome.storage.local`:

| Field | Type | Description |
|-------|------|-------------|
| `syncedSubmissions` | `string[]` | IDs of successfully synced submissions |
| `currentStreak` | `number` | Current consecutive days with accepted submissions |
| `bestStreak` | `number` | Longest streak ever |
| `solvedDays` | `string[]` | Dates with accepted submissions (ISO date strings) |

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Codeforces API down | Sync cycle completes without processing new submissions. Existing state is preserved. |
| No ready Codeforces tab + both feeds return 404/fail | Fetch is treated as unavailable and the retry backoff is activated. |
| GitHub API returns 401 | Token expired/revoked — `TOKEN_EXPIRED` message sent to popup. |
| GitHub API returns 403 | Rate-limited responses are deferred; other failures are logged and retried on a later cycle. |
| GitHub API returns 409 (conflict) | Upload fails; the submission remains eligible for a later cycle. |
| Source page is blocked or source remains unavailable | The submission is not marked synced; the cycle stops and the retry backoff is activated. |
| Storage write failure after upload | The submission is not marked synced; a later cycle can safely retry the upload. |
