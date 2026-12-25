import type { Submission } from "../shared/types/codeforces";
import type { Tab, TabsService, ScriptingService } from "../shared/types/browser";
import { unescapeHtml } from "../shared/utils/encoding";
import { generateSubmissionUrl } from "../codeforces";
import {
  extractSourceCode,
  type SourceExtractionResult,
} from "../content/sourceExtractor";

const TAB_EXTRACTION_BUDGET_MS = 30_000;
const SOURCE_POLL_INTERVAL_MS = 500;

function withinTabBudget<T>(
  operation: Promise<T>,
  deadline: number,
  timeoutMessage: string,
  onLateResult?: (result: T) => void,
): Promise<T> {
  const handleLateResult = (result: T) => {
    try {
      onLateResult?.(result);
    } catch (error: unknown) {
      console.error("CF2Git: Failed to handle a late extraction result.", error);
    }
  };
  const remainingMs = deadline - Date.now();
  if (remainingMs <= 0) {
    operation.then(
      handleLateResult,
      (error: unknown) =>
        console.warn("CF2Git: Extraction operation failed after its deadline.", error),
    );
    return Promise.reject(new Error(timeoutMessage));
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      settled = true;
      reject(new Error(timeoutMessage));
    }, remainingMs);

    operation.then(
      (result) => {
        if (!settled && Date.now() >= deadline) {
          settled = true;
          clearTimeout(timeout);
          handleLateResult(result);
          reject(new Error(timeoutMessage));
          return;
        }
        if (settled) {
          handleLateResult(result);
          return;
        }
        settled = true;
        clearTimeout(timeout);
        resolve(result);
      },
      (error: unknown) => {
        if (settled) {
          console.warn("CF2Git: Extraction operation failed after its deadline.", error);
          return;
        }
        settled = true;
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

async function waitForTabComplete(
  tabs: TabsService,
  tabId: number,
  deadline: number,
  submissionId: number,
): Promise<void> {
  let completed = false;
  let resolveCompleted!: () => void;
  const completion = new Promise<void>((resolve) => {
    resolveCompleted = resolve;
  });
  const onUpdated = (updatedTabId: number, info: { status?: string }) => {
    if (updatedTabId === tabId && info.status === "complete") {
      completed = true;
      resolveCompleted();
    }
  };
  const timeoutMessage = `Tab load exceeded the 30s extraction budget for submission ${submissionId}`;

  tabs.onUpdated.addListener(onUpdated);
  try {
    const currentOrCompleted = await withinTabBudget(
      Promise.race([
        tabs.get(tabId).then((currentTab) => currentTab.status === "complete"),
        completion.then(() => true),
      ]),
      deadline,
      timeoutMessage,
    );
    if (currentOrCompleted || completed) return;
    await withinTabBudget(completion, deadline, timeoutMessage);
  } finally {
    tabs.onUpdated.removeListener(
      onUpdated as (...args: unknown[]) => void,
    );
  }
}

function isSourceExtractionResult(
  value: unknown,
): value is SourceExtractionResult {
  if (typeof value !== "object" || value === null) return false;

  const result = value as {
    status?: unknown;
    source?: unknown;
    reason?: unknown;
  };
  if (result.status === "found") return typeof result.source === "string";
  if (result.status === "blocked") return result.reason === "login";
  return (
    result.status === "pending" &&
    (result.reason === "not-ready" ||
      result.reason === "cloudflare" ||
      result.reason === "empty")
  );
}

function describePendingResult(result: SourceExtractionResult): string {
  if (result.status !== "pending") return "Source did not become available";
  if (result.reason === "cloudflare") {
    return "Cloudflare challenge remained active";
  }
  if (result.reason === "empty") return "Source container remained empty";
  return "Source DOM did not become ready";
}

export async function fetchSourceCode(
  sub: Submission,
  tabs: TabsService,
  scripting: ScriptingService,
): Promise<string | null> {
  const url = generateSubmissionUrl(sub);
  const submissionId = sub.id;
  const deadline = Date.now() + TAB_EXTRACTION_BUDGET_MS;
  const timeoutMessage = `Tab extraction exceeded the 30s budget for submission ${submissionId}`;

  console.log(
    `CF2Git: [Extraction] Opening background tab for submission ${submissionId}`,
  );

  let tab: Tab | null = null;

  try {
    const creation = tabs.create({ url, active: false });
    tab = await withinTabBudget(
      creation,
      deadline,
      timeoutMessage,
      (lateTab) => {
        if (lateTab.id == null) return;
        tabs.remove(lateTab.id).catch((error: unknown) =>
          console.error(
            `CF2Git: [Extraction Cleanup Failed] Tab ${lateTab.id}:`,
            error,
          ),
        );
      },
    );
    if (tab.id == null) {
      throw new Error(`Created tab has no ID for submission ${submissionId}`);
    }

    await waitForTabComplete(tabs, tab.id, deadline, submissionId);

    let lastResult: SourceExtractionResult = {
      status: "pending",
      reason: "not-ready",
    };
    while (Date.now() < deadline) {
      const results = await withinTabBudget(
        scripting.executeScript({
          target: { tabId: tab.id },
          func: extractSourceCode,
        }),
        deadline,
        timeoutMessage,
      );

      const result = results?.[0]?.result;
      if (isSourceExtractionResult(result)) {
        if (result.status === "found") {
          console.log(
            `CF2Git: [Extraction OK] Submission ${submissionId}`,
          );
          return unescapeHtml(result.source);
        }
        if (result.status === "blocked") {
          console.error(
            `CF2Git: [Extraction Blocked] Login required for submission ${submissionId}`,
          );
          return null;
        }
        lastResult = result;
      }

      const remainingMs = deadline - Date.now();
      if (remainingMs > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(SOURCE_POLL_INTERVAL_MS, remainingMs)),
        );
      }
    }

    console.error(
      `CF2Git: [Extraction Failed] ${describePendingResult(lastResult)} for ${submissionId}`,
    );
    return null;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(
      `CF2Git: [Extraction Error] Submission ${submissionId}: ${msg}`,
    );
    return null;
  } finally {
    const tabId = tab?.id;
    if (tabId != null) {
      tabs.remove(tabId).catch((error: unknown) =>
        console.error(
          `CF2Git: [Extraction Cleanup Failed] Tab ${tabId}:`,
          error,
        ),
      );
    }
  }
}
