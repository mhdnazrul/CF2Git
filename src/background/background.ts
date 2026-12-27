import { browserApi } from "../platform/browser";
import { ChromeStorageService, ChromeTabsService, ChromeScriptingService, ChromeRuntimeService, ChromeAlarmsService } from "../browser/chrome/adapter";
import { createStore } from "../storage";
import { createRetryEngine } from "../sync";
import { GithubHandler } from "../github";
import type { GithubCredentialStore } from "../github";
import type { RetryState, SyncStorage } from "../sync";
import { getCfStats } from "../cfstats";
import { startScheduler } from "./scheduler";
import { runSyncWorker } from "./syncWorker";
import { getOAuthErrorLogDetail } from "../shared/oauthErrors";

const store = createStore(new ChromeStorageService());

const credentialStore: GithubCredentialStore = {
  getToken: async () => {
    const s = await store.getSettings();
    return s.githubToken || null;
  },
  saveToken: async (token, username) => {
    await store.saveSettings({ githubToken: token, githubUsername: username });
  },
  clear: async () => {
    await store.saveSettings({ githubToken: "", githubUsername: "" });
  },
};

const runtime = new ChromeRuntimeService();
const github = new GithubHandler(credentialStore, () => {
  runtime.sendMessage({ type: "TOKEN_EXPIRED" }).catch(() => {});
});

const alarms = new ChromeAlarmsService();
const tabs = new ChromeTabsService();
const scripting = new ChromeScriptingService();

const SYNC_RETRY_STATE_KEY = "cf2gitSyncRetryState";
const retry = createRetryEngine();
const storage: SyncStorage = {
  getSettings: store.getSettings,
  saveSettings: store.saveSettings,
  getRetryState: async () => {
    const stored = await browserApi.storage.local.get(SYNC_RETRY_STATE_KEY);
    return stored[SYNC_RETRY_STATE_KEY];
  },
  saveRetryState: async (state: RetryState) => {
    await browserApi.storage.local.set({
      [SYNC_RETRY_STATE_KEY]: {
        consecutiveFailures: state.consecutiveFailures,
        lastFailureTime: state.lastFailureTime,
        backoffUntil: state.backoffUntil,
      },
    });
  },
};

startScheduler(alarms, () => {
  runSyncWorker(
    tabs,
    scripting,
    runtime,
    (username, repo, path, contentBase64, message) =>
      github.uploadFile(username, repo, path, contentBase64, message),
    storage,
    retry,
  ).catch((e) =>
    console.error("CF2Git: Top-level sync exception:", e)
  );
});

// ── OAuth ────────────────────────────────────────────────────────────────────

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomHex(len: number): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function handleOAuthFlow(): Promise<void> {
  let flowFailed = false;
  let flowError: unknown;
  let cleanupFailed = false;
  let cleanupError: unknown;

  try {
    const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(64)));
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(codeVerifier),
    );
    const codeChallenge = base64url(new Uint8Array(digest));
    const state = randomHex(16);

    await browserApi.storage.session.set({
      oauthVerifier: codeVerifier,
      oauthState: state,
    });

    const stored = await browserApi.storage.session.get([
      "oauthVerifier",
      "oauthState",
    ]);
    if (
      stored.oauthVerifier !== codeVerifier ||
      stored.oauthState !== state
    ) {
      throw new Error("OAuth session state could not be verified");
    }

    const configuredBrokerUrl = import.meta.env.VITE_OAUTH_BROKER_URL as
      | string
      | undefined;
    if (!configuredBrokerUrl?.trim()) {
      throw new Error("VITE_OAUTH_BROKER_URL is not configured");
    }

    let brokerUrl: URL;
    try {
      brokerUrl = new URL(configuredBrokerUrl.trim());
    } catch {
      throw new Error("VITE_OAUTH_BROKER_URL must be a valid HTTPS origin");
    }
    if (
      brokerUrl.protocol !== "https:" ||
      brokerUrl.username ||
      brokerUrl.password ||
      (brokerUrl.pathname !== "/" && brokerUrl.pathname !== "") ||
      brokerUrl.search ||
      brokerUrl.hash
    ) {
      throw new Error("VITE_OAUTH_BROKER_URL must be a valid HTTPS origin");
    }

    const redirectUri = browserApi.identity.getRedirectURL("oauth-callback");
    const authUrl =
      `${brokerUrl.origin}/api/oauth/authorize` +
      `?redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${encodeURIComponent(state)}` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}` +
      `&code_challenge_method=S256` +
      `&code_verifier=${encodeURIComponent(stored.oauthVerifier)}`;

    const responseUrl = await browserApi.identity.launchWebAuthFlow({
      url: authUrl,
      interactive: true,
    });
    if (!responseUrl) throw new Error("OAuth flow returned no response URL");

    const params = new URL(responseUrl).searchParams;
    const returnedState = params.get("state");
    if (returnedState !== stored.oauthState) {
      throw new Error("OAuth state mismatch — possible CSRF");
    }

    const oauthError = params.get("error");
    if (oauthError) throw new Error(`GitHub OAuth error: ${oauthError}`);

    const returnedToken = params.get("token");
    const username = params.get("username") || "unknown";
    if (!returnedToken) throw new Error("No access token returned from OAuth broker");

    await credentialStore.saveToken(returnedToken, username);
  } catch (error: unknown) {
    flowFailed = true;
    flowError = error;
  } finally {
    try {
      await browserApi.storage.session.remove(["oauthVerifier", "oauthState"]);
    } catch (error: unknown) {
      console.error(
        "CF2Git: Failed to clear OAuth session data.",
        getOAuthErrorLogDetail(error),
      );
      cleanupFailed = true;
      cleanupError = error;
    }
  }

  if (flowFailed) {
    if (cleanupFailed) {
      console.error(
        "CF2Git: OAuth session cleanup also failed.",
        getOAuthErrorLogDetail(cleanupError),
      );
    }
    throw flowError;
  }
  if (cleanupFailed) throw cleanupError;

  console.log("CF2Git: [OAuth] Broadcasting OAUTH_COMPLETE...");
  browserApi.runtime.sendMessage({ type: "OAUTH_COMPLETE", success: true }).catch(() => {});
}

browserApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (
    typeof message !== "object" ||
    message === null ||
    !("type" in message) ||
    typeof message.type !== "string"
  ) {
    return;
  }

  if (message.type === "OAUTH_START") {
    console.log("CF2Git: [OAuth] OAUTH_START message received");
    handleOAuthFlow()
      .then(() => {
        console.log("CF2Git: [OAuth] handleOAuthFlow succeeded, sending success response");
        sendResponse({ success: true });
      })
      .catch((err: unknown) => {
        const message =
          err instanceof Error ? err.message : "OAuth flow failed unexpectedly";
        console.error(
          "CF2Git: [OAuth] handleOAuthFlow failed.",
          getOAuthErrorLogDetail(err),
        );
        sendResponse({ error: message });
      });
    return true;
  }
  if (message.type === "OAUTH_STATUS") {
    store.getSettings().then((s) => {
      sendResponse({ connected: !!s.githubToken, githubUsername: s.githubUsername });
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("CF2Git: Failed to read OAuth status.", error);
      sendResponse({ error: message });
    });
    return true;
  }
  if (message.type === "VALIDATE_REPO") {
    if (typeof message.repo !== "string") {
      sendResponse({ valid: false, error: "Repository name is required." });
      return true;
    }
    const repoName = message.repo;
    validateRepo(repoName, credentialStore)
      .then((result) => sendResponse(result))
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        sendResponse({ valid: false, error: message });
      });
    return true;
  }
  if (message.type === "FETCH_CF_STATS") {
    if (typeof message.handle !== "string" || !message.handle.trim()) {
      sendResponse({ success: false, error: "Codeforces handle is required" });
      return true;
    }
    getCfStats(message.handle.trim())
      .then((stats) => sendResponse({ success: true, stats }))
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        sendResponse({ success: false, error: message });
      });
    return true;
  }
});

async function validateRepo(
  repo: string,
  creds: GithubCredentialStore
): Promise<{ valid: boolean; error?: string }> {
  const parts = repo.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: "Invalid repository format. Use owner/repo." };
  }
  const [owner, repoName] = parts;

  const token = await creds.getToken();
  if (!token) {
    return { valid: false, error: "Not authenticated with GitHub. Please re-authenticate." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github.v3+json",
        },
        signal: controller.signal,
      },
    );

    if (response.status === 200) {
      const data = await response.json();
      if (controller.signal.aborted) {
        throw new Error("Repository validation timed out.");
      }
      if (data.permissions && !data.permissions.push) {
        return { valid: false, error: "You don't have write access to this repository." };
      }
      return { valid: true };
    }
    if (response.status === 404) {
      return { valid: false, error: "Repository not found." };
    }
    if (response.status === 403) {
      return { valid: false, error: "Access denied to this repository." };
    }
    return { valid: false, error: `GitHub API error (${response.status}). Please try again.` };
  } catch (error: unknown) {
    if (controller.signal.aborted) {
      throw new Error("Repository validation timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
