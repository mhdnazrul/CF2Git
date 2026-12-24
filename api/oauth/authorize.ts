import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  GITHUB_AUTH_URL,
  OAUTH_SCOPE,
  createOAuthNonce,
  createPkceChallenge,
  getOAuthCallbackUrl,
  isValidCodeVerifier,
  isValidExtensionState,
  isValidRedirectUri,
  serializeOAuthCookie,
} from "./_utils.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");

  const {
    redirect_uri: redirectUri,
    state: extensionState,
    code_challenge: codeChallenge,
    code_challenge_method: codeChallengeMethod,
    code_verifier: codeVerifier,
  } = req.query;

  if (
    typeof redirectUri !== "string" ||
    typeof extensionState !== "string" ||
    typeof codeChallenge !== "string" ||
    typeof codeVerifier !== "string"
  ) {
    return res.status(400).json({
      error: "Missing required OAuth parameters",
    });
  }

  if (!isValidRedirectUri(redirectUri)) {
    return res.status(400).json({ error: "Invalid redirect_uri" });
  }

  if (!isValidExtensionState(extensionState)) {
    return res.status(400).json({ error: "Invalid OAuth state" });
  }

  if (
    codeChallengeMethod !== "S256" ||
    !isValidCodeVerifier(codeVerifier) ||
    codeChallenge !== createPkceChallenge(codeVerifier)
  ) {
    return res.status(400).json({ error: "Invalid PKCE parameters" });
  }

  const callbackUrl = getOAuthCallbackUrl();
  if (!callbackUrl) {
    return res.status(500).json({
      error: "OAUTH_CALLBACK_URL must be configured as an HTTPS callback URL",
    });
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({ error: "GITHUB_CLIENT_ID not configured" });
  }

  const nonce = createOAuthNonce();
  res.setHeader(
    "Set-Cookie",
    serializeOAuthCookie({
      nonce,
      extensionState,
      redirectUri,
      codeVerifier,
      codeChallenge,
      createdAt: Date.now(),
    }),
  );

  const githubUrl =
    `${GITHUB_AUTH_URL}` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
    `&scope=${OAUTH_SCOPE}` +
    `&state=${encodeURIComponent(nonce)}` +
    `&code_challenge=${encodeURIComponent(codeChallenge)}` +
    `&code_challenge_method=S256`;

  return res.redirect(307, githubUrl);
}
