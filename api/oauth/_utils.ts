import { createHash, randomBytes } from "node:crypto";

const ALLOWED_REDIRECT_PATTERNS = [
  /^chrome-extension:\/\/[a-p]{32}\/oauth-callback(\?.*)?$/,
  /^https:\/\/[a-p]{32}\.chromiumapp.org\/oauth-callback(\?.*)?$/,
  /^https:\/\/[0-9a-f]{40}\.extensions\.allizom\.org\/oauth-callback(\?.*)?$/,
];

const OAUTH_COOKIE_MAX_AGE_SECONDS = 600;
const OAUTH_COOKIE_PREFIX = "__Host-cf2git-oauth-";

const GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_API_URL = "https://api.github.com/user";
const OAUTH_SCOPE = "repo";

export interface OAuthFlowCookie {
  nonce: string;
  extensionState: string;
  redirectUri: string;
  codeVerifier: string;
  codeChallenge: string;
  createdAt: number;
}

function isValidRedirectUri(uri: string): boolean {
  return ALLOWED_REDIRECT_PATTERNS.some((pattern) => pattern.test(uri));
}

function isValidExtensionState(state: string): boolean {
  return /^[a-f0-9]{32}$/.test(state);
}

function isValidOAuthNonce(nonce: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(nonce);
}

function isValidCodeVerifier(verifier: string): boolean {
  return /^[A-Za-z0-9._~-]{43,128}$/.test(verifier);
}

function createPkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

function createOAuthNonce(): string {
  return randomBytes(32).toString("base64url");
}

function getOAuthCallbackUrl(): string | null {
  const configuredUrl = process.env.OAUTH_CALLBACK_URL?.trim();
  if (!configuredUrl) return null;

  try {
    const callbackUrl = new URL(configuredUrl);
    const hostname = callbackUrl.hostname.toLowerCase();
    if (
      callbackUrl.protocol !== "https:" ||
      callbackUrl.username ||
      callbackUrl.password ||
      callbackUrl.pathname !== "/api/oauth/callback" ||
      callbackUrl.search ||
      callbackUrl.hash ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]"
    ) {
      return null;
    }

    return callbackUrl.toString();
  } catch {
    return null;
  }
}

function oauthCookieName(nonce: string): string {
  return `${OAUTH_COOKIE_PREFIX}${nonce}`;
}

function isOAuthFlowCookie(value: unknown, nonce: string): value is OAuthFlowCookie {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const flow = value as Record<string, unknown>;
  if (
    flow.nonce !== nonce ||
    typeof flow.extensionState !== "string" ||
    !isValidExtensionState(flow.extensionState) ||
    typeof flow.redirectUri !== "string" ||
    !isValidRedirectUri(flow.redirectUri) ||
    typeof flow.codeVerifier !== "string" ||
    !isValidCodeVerifier(flow.codeVerifier) ||
    typeof flow.codeChallenge !== "string" ||
    flow.codeChallenge !== createPkceChallenge(flow.codeVerifier) ||
    typeof flow.createdAt !== "number"
  ) {
    return false;
  }

  const age = Date.now() - flow.createdAt;
  return age >= 0 && age <= OAUTH_COOKIE_MAX_AGE_SECONDS * 1000;
}

function serializeOAuthCookie(flow: OAuthFlowCookie): string {
  const value = Buffer.from(JSON.stringify(flow)).toString("base64url");
  return `${oauthCookieName(flow.nonce)}=${value}; Path=/; Max-Age=${OAUTH_COOKIE_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

function clearOAuthCookie(nonce: string): string {
  return `${oauthCookieName(nonce)}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax`;
}

function readOAuthCookie(
  headers: { cookie?: string | string[] },
  nonce: string,
): OAuthFlowCookie | null {
  const cookieHeader = Array.isArray(headers.cookie)
    ? headers.cookie.join(";")
    : headers.cookie;
  if (!cookieHeader) return null;

  const cookieName = oauthCookieName(nonce);
  const cookieValue = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .map((cookie) => {
      const separator = cookie.indexOf("=");
      return separator === -1
        ? null
        : { name: cookie.slice(0, separator), value: cookie.slice(separator + 1) };
    })
    .find((cookie) => cookie?.name === cookieName)?.value;

  if (!cookieValue) return null;

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(cookieValue, "base64url").toString("utf8"),
    );
    return isOAuthFlowCookie(parsed, nonce) ? parsed : null;
  } catch {
    return null;
  }
}

function buildExtensionRedirectUrl(
  redirectUri: string,
  parameters: Record<string, string>,
): string {
  const destination = new URL(redirectUri);
  for (const [key, value] of Object.entries(parameters)) {
    destination.searchParams.set(key, value);
  }
  return destination.toString();
}

export {
  OAUTH_SCOPE,
  GITHUB_AUTH_URL,
  GITHUB_TOKEN_URL,
  GITHUB_USER_API_URL,
  isValidRedirectUri,
  isValidExtensionState,
  isValidOAuthNonce,
  isValidCodeVerifier,
  createPkceChallenge,
  createOAuthNonce,
  getOAuthCallbackUrl,
  serializeOAuthCookie,
  clearOAuthCookie,
  readOAuthCookie,
  buildExtensionRedirectUrl,
};
