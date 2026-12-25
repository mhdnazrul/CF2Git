import type { Submission } from "../shared/types/codeforces";
import type { Tab, TabsService, ScriptingService } from "../shared/types/browser";
import { isSupportedCodeforcesUrl } from "../codeforces";
import { fetchSubmissions, type InjectedFetchResult } from "../content/tier1Fetcher";

function isInjectedFetchResult(value: unknown): value is InjectedFetchResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const result = value as Record<string, unknown>;
  return (
    typeof result.ok === "boolean" &&
    typeof result.status === "number" &&
    typeof result.isHtml === "boolean" &&
    Object.prototype.hasOwnProperty.call(result, "body") &&
    (result.error === undefined || typeof result.error === "string")
  );
}

export async function fetchCodeforcesSubmissionsTier1(
  cfTabId: number,
  apiUrl: string,
  tabs: TabsService,
  scripting: ScriptingService,
  onBlock?: (reason: string) => void,
): Promise<Submission[] | null> {
  const maxAttempts = 2;
  let lastError = "unknown";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const attemptDelay = attempt > 1 ? 4000 : 0;
    if (attemptDelay > 0) {
      console.log(
        `CF2Git: [API Tier 1] Retry ${attempt}/${maxAttempts} — waiting ${attemptDelay / 1000}s…`,
      );
      await new Promise((r) => setTimeout(r, attemptDelay));
    }

    try {
      let tab: Tab;
      try {
        tab = await tabs.get(cfTabId);
      } catch {
        console.warn(
          `CF2Git: [API Tier 1] Cannot access Codeforces tab; failing over to Tier 2.`,
        );
        return null;
      }

      if (
        tab.status !== "complete" ||
        !isSupportedCodeforcesUrl(tab.url)
      ) {
        console.info(
          "CF2Git: [API Tier 1] Skipping injection into a non-ready or unsupported tab; failing over to Tier 2.",
        );
        return null;
      }

      let injectionResult: unknown;
      try {
        injectionResult = await scripting.executeScript({
          target: { tabId: cfTabId },
          func: fetchSubmissions as (...args: unknown[]) => unknown,
          args: [apiUrl],
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
          `CF2Git: [API Tier 1] Script injection is unavailable in this tab (${message}); failing over to Tier 2.`,
        );
        return null;
      }

      const rawResult = Array.isArray(injectionResult)
        ? injectionResult[0]?.result
        : undefined;

      if (!isInjectedFetchResult(rawResult)) {
        lastError = "Script injection returned no usable result";
        console.warn(
          `CF2Git: [API Tier 1] ${lastError}; failing over to Tier 2.`,
        );
        return null;
      }

      const raw = rawResult;

      if (raw.error && !raw.ok) {
        lastError = `Network error: ${raw.error}`;
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}`,
        );
        continue;
      }

      if (raw.isHtml) {
        lastError = `Cloudflare HTML challenge (HTTP ${raw.status})`;
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}; activating cooldown.`,
        );
        onBlock?.(lastError);
        return null;
      }

      if (!raw.ok) {
        if (raw.status === 403 || raw.status === 429) {
          lastError = `HTTP ${raw.status}`;
          console.warn(
            `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}; activating cooldown.`,
          );
          onBlock?.(`Tier 1 ${lastError}`);
          return null;
        }
        if (raw.status === 503 || raw.status === 502) {
          console.warn(
            `CF2Git: [API Tier 1] Attempt ${attempt} — HTTP ${raw.status}. Fail-fast to Tier 2.`,
          );
          return null;
        }
        lastError = `HTTP ${raw.status}`;
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}`,
        );
        continue;
      }

      const data = raw.body;

      if (data === null || typeof data !== "object" || Array.isArray(data)) {
        lastError = "Response body is not a plain object";
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}`,
        );
        continue;
      }

      const cfResponse = data as Record<string, unknown>;

      if (cfResponse["status"] !== "OK") {
        const comment =
          typeof cfResponse["comment"] === "string"
            ? cfResponse["comment"]
            : "none";
        lastError = `CF API status="${cfResponse["status"]}" comment="${comment}"`;
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}`,
        );
        continue;
      }

      if (!Array.isArray(cfResponse["result"])) {
        lastError = "CF API result field is not an array";
        console.warn(
          `CF2Git: [API Tier 1] Attempt ${attempt} — ${lastError}`,
        );
        continue;
      }

      const resultArray = cfResponse["result"] as Submission[];
      console.log(
        `CF2Git: [API Tier 1] Attempt ${attempt} — SUCCESS. ` +
          `Received ${resultArray.length} submission(s).`,
      );
      return resultArray;
    } catch (e: unknown) {
      lastError = e instanceof Error ? e.message : String(e);
      console.warn(
        `CF2Git: [API Tier 1] Attempt ${attempt} — Request unavailable: ${lastError}`,
      );
    }
  }

  console.warn(
    `CF2Git: [API Tier 1] All ${maxAttempts} attempts failed. ` +
      `Last error: "${lastError}". Attempting Tier 2 (RSS).`,
  );
  return null;
}
