import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  GITHUB_TOKEN_URL,
  GITHUB_USER_API_URL,
  buildExtensionRedirectUrl,
  clearOAuthCookie,
  getOAuthCallbackUrl,
  isValidOAuthNonce,
  readOAuthCookie,
} from "./_utils.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");

  const { code, state: brokerNonce, error: oauthError } = req.query;
  if (typeof brokerNonce !== "string" || !isValidOAuthNonce(brokerNonce)) {
    return res.status(400).json({ error: "Missing or invalid OAuth state" });
  }

  res.setHeader("Set-Cookie", clearOAuthCookie(brokerNonce));
  const flow = readOAuthCookie(req.headers, brokerNonce);
  if (!flow) {
    return res.status(400).json({ error: "OAuth session expired or invalid" });
  }

  const callbackUrl = getOAuthCallbackUrl();
  if (!callbackUrl) {
    return res.redirect(
      307,
      buildExtensionRedirectUrl(flow.redirectUri, {
        error: "broker_configuration_missing",
        state: flow.extensionState,
      }),
    );
  }

  if (oauthError) {
    const error = typeof oauthError === "string" ? oauthError : "oauth_error";
    return res.redirect(
      307,
      buildExtensionRedirectUrl(flow.redirectUri, {
        error,
        state: flow.extensionState,
      }),
    );
  }

  if (typeof code !== "string" || !code) {
    return res.redirect(
      307,
      buildExtensionRedirectUrl(flow.redirectUri, {
        error: "missing_code",
        state: flow.extensionState,
      }),
    );
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.redirect(
      307,
      buildExtensionRedirectUrl(flow.redirectUri, {
        error: "broker_configuration_missing",
        state: flow.extensionState,
      }),
    );
  }

  let token: string;
  try {
    const tokenRes = await fetch(GITHUB_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: flow.codeVerifier,
        redirect_uri: callbackUrl,
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      const description =
        tokenData.error_description ||
        tokenData.error ||
        "token_exchange_failed";
      return res.redirect(
        307,
        buildExtensionRedirectUrl(flow.redirectUri, {
          error: description,
          state: flow.extensionState,
        }),
      );
    }

    token = tokenData.access_token;
  } catch {
    return res.redirect(
      307,
      buildExtensionRedirectUrl(flow.redirectUri, {
        error: "token_exchange_network_error",
        state: flow.extensionState,
      }),
    );
  }

  let username: string;
  try {
    const userRes = await fetch(GITHUB_USER_API_URL, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const userData = (await userRes.json()) as { login?: string };
    username = userData.login || "unknown";
  } catch {
    username = "unknown";
  }

  return res.redirect(
    307,
    buildExtensionRedirectUrl(flow.redirectUri, {
      token,
      username,
      state: flow.extensionState,
    }),
  );
}
