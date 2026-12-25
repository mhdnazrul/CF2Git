# Codeforces Integration

The `src/codeforces/` module handles all interactions with the Codeforces API, including fetching submissions, parsing the RSS feed, and extracting source code URLs.

## Module Structure

```
src/codeforces/
└── index.ts          # Codeforces API client
```

## API Endpoints Used

### `user.status`

Fetches recent submissions for a user:

```
GET https://codeforces.com/api/user.status?handle={handle}&from=1&count=30
```

- The sync engine requests the latest 30 submissions to detect new work.
- The separate dashboard stats service requests up to 100,000 recent submissions for its aggregate counts; users with more submissions may see partial statistics.
- Includes verdict, problem metadata, programming language, and submission time.
- Used by sync and stats with different limits for their respective purposes.

### `user.info`

Fetches the current and maximum rating and rank:

```
GET https://codeforces.com/api/user.info?handles={handle}
```

- Used by the statistics module for current/max rating and rank.

### RSS Feed

Fallback feed for submission metadata:

```
GET https://codeforces.com/rss/submissions/user/{handle}
GET https://codeforces.com/atom/user/{handle}/submissions
```

- Provides recent submission entries with submission metadata.
- Used as a fallback when Tier 1 is unavailable.
- Does NOT include source code — only submission metadata (problem name, language, timestamp).
- Fetched with a 15-second timeout to prevent hanging requests.

## Dual-Tier Source Fetching

CF2Git uses a dual-tier strategy to fetch submission source code:

### Tier 1: Active Tab (Content Script)

When the user has a completed `codeforces.com` tab open, the background injects `fetchSubmissions()` from `src/content/tier1Fetcher.ts` to fetch `user.status` with the tab's session cookies.

**Flow:**
1. The background verifies the tab is complete and has the supported Codeforces URL.
2. The injected function fetches the latest 30 submissions from `user.status`.
3. If injection or the API request is unavailable, the sync worker falls back to RSS/Atom.

**Why this works:** The content script runs in the context of the authenticated Codeforces session, which bypasses Cloudflare's bot protection.

### Tier 2: RSS Feed (Fallback)

When Tier 1 is unavailable, the extension falls back to the RSS feed and then the Atom feed. These provide:

- Submission metadata (problem name, language, contest ID, submission ID).
- **No source code** — feed metadata is followed by a separate temporary submission tab, where the extension polls for source code for up to 30 seconds.
- At most five new source tabs are opened sequentially in one sync cycle; a failed extraction stops that cycle and activates backoff.

Each feed request has a 15-second timeout. A 404 means that feed is unavailable; if both tiers fail, the sync backoff is activated. HTTP 403/429 responses and Cloudflare HTML challenges activate cooldown immediately. A valid feed with no accepted submissions is treated as a successful empty result.

## Statistics Module

The `src/cfstats/` module fetches Codeforces user statistics:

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

1. Fetches up to 100,000 recent submissions from `user.status` to count verdicts and unique solved problems.
2. Fetches `user.info` for current/max rating and rank.
3. Both requests share a 15-second `AbortController` timeout.
4. Results are cached in `browserApi.storage.local` for **10 minutes**.

### Caching

- **TTL:** 10 minutes.
- **Storage:** Cached data is stored in `browserApi.storage.local` and persists across service-worker restarts.
- **Invalidation:** Entries expire after 10 minutes or are cleared by Reset All.
- **Concurrent requests:** Requests for the same handle share one in-flight fetch.

## Polling

The sync engine polls the Codeforces API every **60 seconds** via Chrome Alarms.

- The alarm is created with `periodInMinutes: 1`.
- On each tick, the sync worker loads settings and fetches `user.status`.
- The latest 30 submissions are checked each cycle; synced submission IDs prevent duplicate uploads.

## Language Detection

Codeforces uses language tags (e.g., "GNU C++20 (64-bit, msys 2)") that are mapped to file extensions via the language map in `src/shared/utils/languageMap.ts`.

| Codeforces Language | File Extension |
|-------------------|----------------|
| C++ (GNU, MSVC) | `.cpp` |
| Python (PyPy, Python) | `.py` |
| Java | `.java` |
| JavaScript (Node, V8) | `.js` |
| Kotlin | `.kt` |
| Rust | `.rs` |
| Go | `.go` |
| C (GNU, MSVC) | `.c` |
| Delphi | `.dpr` |
| C# (Mono, .NET) | `.cs` |
| Ruby | `.rb` |
| PHP | `.php` |
| Haskell | `.hs` |
| Scala | `.scala` |
| Perl | `.pl` |
| Pascal | `.pas` |
| Lua | `.lua` |
| ... | ... |

Unknown languages fall back to `.txt`.
