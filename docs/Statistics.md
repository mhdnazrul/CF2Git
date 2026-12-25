# Statistics Module

The `src/statistics/` module computes streak data and weekly progress for the dashboard.

## Module Structure

```
src/statistics/
└── index.ts          # Streak math and calendar computation
```

## Streak Calculation

### Current Streak

When a new accepted submission is synced, its local submission date (`creationTimeSeconds`) is added to `solvedDays`. The streak increments if the previous accepted date was yesterday, stays unchanged if it was the same day, and starts at 1 otherwise. A sync-cycle check resets a nonzero current streak to 0 when the last accepted date is older than yesterday. `solvedDays` is pruned to the most recent 30 days. If a feed entry has no usable timestamp, the sync records the upload without inventing a solve date.

### Best Streak

The best streak is the maximum value the current streak has ever reached. It is stored in settings and updated whenever the current streak exceeds it.

```
bestStreak = max(bestStreak, currentStreak)
```

## Weekly Calendar

The weekly calendar shows a 7-day grid (Sunday through Saturday) indicating which days had solved submissions.

```ts
interface DayProgress {
  day: string;       // "S", "M", "T", "W", "T", "F", "S"
  dateStr: string;   // ISO date string
  solved: boolean;   // true if at least one AC submission
  isFuture: boolean; // true if the day is in the future
  isToday: boolean;  // true if the day is today
}
```

The calendar is computed from the `solvedDays` array and displayed in the dashboard as a row of colored cells.

## Data Flow

```
Codeforces API (user.status)
       │
       ▼
Sync Engine processes new AC submissions
       │
       ▼
statistics/index.ts:
  - Adds the submission's local date to solvedDays
  - Updates currentStreak based on the previous accepted date
  - Updates bestStreak if needed
       │
       ▼
Storage: saves solvedDays, currentStreak, bestStreak
       │
       ▼
Popup Dashboard:
  - ApiContext loads settings
  - buildStats() computes weekly calendar
  - Streak numbers and calendar displayed
```

## Data Storage

Streak data is stored as part of `AppSettings` in `chrome.storage.local`:

```ts
interface AppSettings {
  solvedDays: string[];     // Dates with AC submissions (ISO format)
  currentStreak: number;
  bestStreak: number;
}
```

## Codeforces Statistics (CfStats)

The `src/cfstats/` module fetches additional Codeforces profile data for the dashboard:

```ts
interface CfStats {
  totalSubmissions: number;
  accepted: number;
  wrongAnswer: number;
  timeLimitExceeded: number;
  runtimeError: number;
  compilationError: number;
  memoryLimitExceeded: number;
  outputLimitExceeded: number;
  presentationError: number;
  uniqueSolvedProblems: number;
  acceptanceRate: number;
  currentRating: number | null;
  maxRating: number | null;
  currentRank: string | null;
  maxRank: string | null;
}
```

### How It Works

1. Fetches up to 100,000 recent submissions from `user.status` for verdict totals and unique solved problems.
2. Fetches `user.info` for current/max rating and rank.
3. Both API requests share a 15-second `AbortController` timeout.

### Caching

CfStats are cached for **10 minutes**:

- The popup requests stats via `FETCH_CF_STATS`; the background reads/writes the local cache.
- The cache persists across service-worker restarts and is cleared by Reset All.
- No server-side cache is used.

## Error States

| State | UI Behavior |
|-------|-------------|
| Loading | Dashboard shows loading skeleton |
| Error (API down) | Dashboard shows error message with Retry button |
| Error (invalid handle) | Dashboard shows error with Retry button |
| Success | Dashboard displays stats |
| Not yet fetched | Dashboard shows initial loading state |
