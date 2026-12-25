import type { Submission } from "../shared/types/codeforces";
import type { AppSettings } from "../storage";
import { toLocalDateString } from "../shared/utils/date";
import { utf8ToBase64 } from "../shared/utils/encoding";
import { generateFilePath } from "../shared/utils/formatters";
import {
  isAcceptedSubmission,
  getProblemId,
  fetchRssFeed,
  createApiUrl,
} from "../codeforces";
import { computeStreak } from "../statistics";

export interface RetryState {
  consecutiveFailures: number;
  lastFailureTime: number;
  lastFailureReason: string;
  backoffUntil: number;
}

export interface RetryConfig {
  maxConsecutiveFailures: number;
  backoffBaseMs: number;
  backoffCapMs: number;
}

export interface RetryEngine {
  readonly state: RetryState;
  restoreState(persisted: unknown): void;
  isInBackoff(): boolean;
  recordFailure(reason: string): number;
  recordSuccess(): void;
}

export interface SyncServices {
  findCodeforcesTab(): Promise<number | null>;
  fetchTier1(cfTabId: number, apiUrl: string): Promise<Submission[] | null>;
  extractSource(sub: Submission): Promise<string | null>;
  uploadFile(
    username: string,
    repo: string,
    path: string,
    contentBase64: string,
    message: string,
  ): Promise<boolean>;
  notify(event: "SYNC_SUCCESS"): void;
}

export interface SyncStorage {
  getSettings(): Promise<AppSettings>;
  saveSettings(partial: Partial<AppSettings>): Promise<void>;
  getRetryState(): Promise<unknown>;
  saveRetryState(state: RetryState): Promise<void>;
}

const DEFAULTS: RetryConfig = {
  maxConsecutiveFailures: 8,
  backoffBaseMs: 30_000,
  backoffCapMs: 960_000,
};

const MAX_SOURCE_EXTRACTIONS_PER_CYCLE = 5;

let isSyncing = false;

export function createRetryEngine(config?: Partial<RetryConfig>): RetryEngine {
  const cfg = { ...DEFAULTS, ...config };
  const state: RetryState = {
    consecutiveFailures: 0,
    lastFailureTime: 0,
    lastFailureReason: "",
    backoffUntil: 0,
  };

  return {
    get state() {
      return state;
    },

    restoreState(persisted: unknown): void {
      const resetState = () => {
        state.consecutiveFailures = 0;
        state.lastFailureTime = 0;
        state.lastFailureReason = "";
        state.backoffUntil = 0;
      };
      if (persisted == null) {
        resetState();
        return;
      }
      if (typeof persisted !== "object" || Array.isArray(persisted)) {
        console.warn("CF2Git: Ignoring invalid persisted sync retry state.");
        return;
      }

      const saved = persisted as Record<string, unknown>;
      const consecutiveFailures = saved.consecutiveFailures;
      const lastFailureTime = saved.lastFailureTime;
      const backoffUntil = saved.backoffUntil;
      if (
        typeof consecutiveFailures !== "number" ||
        !Number.isInteger(consecutiveFailures) ||
        typeof lastFailureTime !== "number" ||
        !Number.isFinite(lastFailureTime) ||
        lastFailureTime < 0 ||
        typeof backoffUntil !== "number" ||
        !Number.isFinite(backoffUntil) ||
        backoffUntil < 0
      ) {
        console.warn("CF2Git: Ignoring invalid persisted sync retry state.");
        return;
      }

      const failures = Math.max(
        0,
        Math.min(cfg.maxConsecutiveFailures, consecutiveFailures),
      );
      if (failures === 0) {
        resetState();
        return;
      }

      state.consecutiveFailures = failures;
      state.lastFailureTime = lastFailureTime;
      state.lastFailureReason = "Previous sync failure";
      state.backoffUntil = Math.min(
        backoffUntil,
        Date.now() + cfg.backoffCapMs,
      );
    },

    isInBackoff(): boolean {
      return state.backoffUntil > Date.now();
    },

    recordFailure(reason: string): number {
      state.consecutiveFailures = Math.min(
        state.consecutiveFailures + 1,
        cfg.maxConsecutiveFailures,
      );
      state.lastFailureTime = Date.now();
      state.lastFailureReason = reason;

      const delayMs = Math.min(
        cfg.backoffBaseMs * Math.pow(2, state.consecutiveFailures - 1),
        cfg.backoffCapMs,
      );
      state.backoffUntil = Date.now() + delayMs;

      console.warn(
        `CF2Git: [Backoff] Failure #${state.consecutiveFailures} — ` +
          `reason: "${reason}". ` +
          `Next retry allowed in ${Math.round(delayMs / 1000)}s ` +
          `(at ${new Date(state.backoffUntil).toLocaleTimeString()}).`,
      );
      return delayMs;
    },

    recordSuccess(): void {
      if (state.consecutiveFailures > 0) {
        console.log(
          `CF2Git: [Backoff] API recovered after ${state.consecutiveFailures} failure(s). Resetting backoff.`,
        );
      }
      state.consecutiveFailures = 0;
      state.lastFailureTime = 0;
      state.lastFailureReason = "";
      state.backoffUntil = 0;
    },
  };
}

async function checkStreakBreak(
  settings: AppSettings,
  todayStr: string,
  notify: (event: "SYNC_SUCCESS") => void,
  saveSettings: (partial: Partial<AppSettings>) => Promise<void>,
): Promise<void> {
  const lastAccepted = settings.lastAcceptedDate;
  if (!lastAccepted) return;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toLocalDateString(yesterday);

  if (lastAccepted !== todayStr && lastAccepted !== yesterdayStr) {
    if (settings.currentStreak !== 0) {
      console.log("CF2Git: Streak broken — resetting to 0");
      await saveSettings({ currentStreak: 0 });
      notify("SYNC_SUCCESS");
    }
  }
}

async function updateStreak(
  storage: SyncStorage,
  submission: Submission,
): Promise<
  | Pick<
      AppSettings,
      "currentStreak" | "bestStreak" | "lastAcceptedDate" | "solvedDays"
    >
  | null
> {
  if (
    typeof submission.creationTimeSeconds !== "number" ||
    !Number.isFinite(submission.creationTimeSeconds)
  ) {
    return null;
  }
  const submissionDate = new Date(submission.creationTimeSeconds * 1000);
  if (Number.isNaN(submissionDate.getTime())) return null;

  const settings = await storage.getSettings();
  const result = computeStreak(
    settings.currentStreak,
    settings.lastAcceptedDate,
    settings.solvedDays,
    settings.bestStreak,
    submissionDate,
  );
  return {
    currentStreak: result.newStreak,
    bestStreak: result.newBestStreak,
    lastAcceptedDate: result.newLastAcceptedDate,
    solvedDays: result.updatedSolvedDays,
  };
}

async function fetchSubmissionsDualTier(
  cfTabId: number | null,
  handle: string,
  apiUrl: string,
  services: SyncServices,
  retry: RetryEngine,
): Promise<Submission[] | null> {
  if (cfTabId !== null) {
    console.log("CF2Git: [Dual Tier] Attempting Tier 1 (Official API)…");
    const tier1Result = await services.fetchTier1(cfTabId, apiUrl);
    if (tier1Result !== null) return tier1Result;
    if (retry.isInBackoff()) return null;
  } else {
    console.log(
      "CF2Git: [Dual Tier] No CF tab open. Skipping Tier 1, attempting Tier 2 (RSS).…",
    );
  }

  console.log("CF2Git: [Dual Tier] Attempting Tier 2 (RSS Feed)…");
  const tier2Result = await fetchRssFeed(handle, (reason) =>
    retry.recordFailure(reason),
  );
  if (tier2Result !== null) return tier2Result;
  if (retry.isInBackoff()) return null;

  console.warn(
    "CF2Git: [Dual Tier] Both Tier 1 (API) and Tier 2 (RSS) failed. " +
      "Activating exponential backoff.",
  );
  retry.recordFailure("Dual-tier fetch: both API and RSS failed");
  return null;
}

async function processSubmissions(
  acceptedSubmissions: Submission[],
  synced: Set<string>,
  settings: AppSettings,
  services: SyncServices,
  storage: SyncStorage,
): Promise<boolean> {
  let sourceExtractions = 0;
  for (const sub of [...acceptedSubmissions].reverse()) {
    const submissionId = sub.id.toString();

    if (synced.has(submissionId)) continue;

    if (
      !sub.problem?.index ||
      !sub.problem?.name ||
      !sub.programmingLanguage
    ) {
      console.error(
        `CF2Git: Submission ${submissionId} has malformed problem data — skipping.`,
        sub,
      );
      continue;
    }

    if (sourceExtractions >= MAX_SOURCE_EXTRACTIONS_PER_CYCLE) break;
    sourceExtractions++;

    const problemId = getProblemId(sub);
    const problemName = sub.problem.name;
    const language = sub.programmingLanguage;

    console.log(
      `CF2Git: Processing new submission ${submissionId} — ${problemId} (${language})`,
    );

    const code = await services.extractSource(sub);
    if (!code) {
      console.warn(
        `CF2Git: Source extraction failed for ${submissionId}; stopping this cycle.`,
      );
      return true;
    }

    const path = generateFilePath(
      problemId,
      problemName,
      language,
      settings.useSubdirectory,
      settings.subdirectoryName,
    );

    const commitMsg = `Sync Codeforces: ${problemId} - ${problemName} [${language}]`;
    const contentBase64 = utf8ToBase64(code);

    const ghRepo = settings.githubRepo;
    const repoOwner = ghRepo.includes("/") ? ghRepo.split("/")[0] : settings.githubUsername;
    const repoName = ghRepo.includes("/") ? ghRepo.split("/")[1] : ghRepo;

    console.log(
      `CF2Git: Uploading ${path} → ${repoOwner}/${repoName}`,
    );

    const success = await services.uploadFile(
      repoOwner,
      repoName,
      path,
      contentBase64,
      commitMsg,
    );

    if (success) {
      console.log(`CF2Git: ✅ Synced ${submissionId} to GitHub`);
      const streakUpdate = await updateStreak(storage, sub);
      try {
        await storage.saveSettings({
          syncedSubmissions: [...synced, submissionId],
          ...(streakUpdate ?? {}),
        });
      } catch (error: unknown) {
        console.error(
          `CF2Git: Upload succeeded for ${submissionId}, but its sync state could not be saved.`,
          error,
        );
        throw error;
      }
      synced.add(submissionId);
      if (streakUpdate) {
        console.log(
          `CF2Git: Streak updated → ${streakUpdate.currentStreak} (best: ${streakUpdate.bestStreak})`,
        );
      }
      services.notify("SYNC_SUCCESS");
    } else {
      console.error(
        `CF2Git: ❌ GitHub push failed for ${submissionId} — will retry next cycle.`,
      );
    }

    await new Promise((r) => setTimeout(r, 2500));
  }
  return false;
}

export async function runSync(
  services: SyncServices,
  storage: SyncStorage,
  retry: RetryEngine,
): Promise<void> {
  if (isSyncing) {
    console.log("CF2Git: Sync already in progress, skipping.");
    return;
  }

  isSyncing = true;

  try {
    try {
      retry.restoreState(await storage.getRetryState());
    } catch (error: unknown) {
      console.error(
        "CF2Git: Failed to restore sync retry state; using in-memory state.",
        error,
      );
    }
    if (retry.isInBackoff()) {
      const waitSec = Math.round(
        (retry.state.backoffUntil - Date.now()) / 1000,
      );
      console.log(
        `CF2Git: [Backoff] In cooldown — ${waitSec}s remaining ` +
          `(last failure: "${retry.state.lastFailureReason}"). Skipping this tick.`,
      );
      return;
    }

    const settings = await storage.getSettings();
    const now = new Date();
    const todayStr = toLocalDateString(now);

    await checkStreakBreak(
      settings,
      todayStr,
      services.notify,
      storage.saveSettings.bind(storage),
    );

    if (
      !settings.githubToken ||
      !settings.githubRepo ||
      !settings.githubUsername ||
      !settings.codeforcesHandle
    ) {
      console.log(
        "CF2Git: Sync aborted — missing GitHub credentials or Codeforces handle.",
      );
      return;
    }

    const cfTabId = await services.findCodeforcesTab();

    if (cfTabId === null) {
      console.log(
        "CF2Git: No Codeforces tab open. Will attempt RSS feed fallback.",
      );
    }

    const apiUrl = createApiUrl(settings.codeforcesHandle.trim());

    const submissions = await fetchSubmissionsDualTier(
      cfTabId,
      settings.codeforcesHandle.trim(),
      apiUrl,
      services,
      retry,
    );

    if (!submissions) return;

    const acceptedSubmissions = submissions.filter(isAcceptedSubmission);

    if (acceptedSubmissions.length === 0) {
      console.log("CF2Git: No accepted submissions in latest batch.");
      retry.recordSuccess();
      return;
    }

    const synced = new Set(settings.syncedSubmissions || []);
    const sourceExtractionFailed = await processSubmissions(
      acceptedSubmissions,
      synced,
      settings,
      services,
      storage,
    );
    if (sourceExtractionFailed) {
      retry.recordFailure("Codeforces source extraction failed");
    } else {
      retry.recordSuccess();
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("CF2Git: Unexpected error in sync loop:", msg);
    retry.recordFailure(`Unexpected error: ${msg}`);
  } finally {
    try {
      await storage.saveRetryState(retry.state);
    } catch (error: unknown) {
      console.error("CF2Git: Failed to persist sync retry state.", error);
    }
    isSyncing = false;
  }
}
