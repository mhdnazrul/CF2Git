export function getOAuthErrorMessage(error: string): string {
  const message = error.toLowerCase();

  if (message.includes("vite_oauth_broker_url is not configured")) {
    return "GitHub sign-in is not configured in this build. Set VITE_OAUTH_BROKER_URL to your HTTPS broker origin and rebuild.";
  }
  if (message.includes("vite_oauth_broker_url")) {
    return "GitHub sign-in has invalid build configuration. Set VITE_OAUTH_BROKER_URL to an HTTPS origin only and rebuild.";
  }
  if (message.includes("broker_configuration_missing")) {
    return "GitHub sign-in is not configured on the authentication server. Check its Vercel OAuth environment variables.";
  }
  if (message.includes("broker_invalid_pkce")) {
    return "The GitHub sign-in security check failed. Please restart authorization.";
  }
  if (
    message.includes("access_denied") ||
    message.includes("cancel") ||
    message.includes("abort") ||
    message.includes("user denied") ||
    message.includes("did not approve")
  ) {
    return "GitHub authorization was canceled.";
  }
  if (
    message.includes("state mismatch") ||
    message.includes("csrf") ||
    message.includes("session state") ||
    message.includes("pkce")
  ) {
    return "The GitHub sign-in security check failed. Please restart authorization.";
  }
  if (message.includes("token_exchange") || message.includes("github oauth error")) {
    return "GitHub could not complete authorization. Check the OAuth App configuration and try again.";
  }
  if (
    message.includes("network") ||
    message.includes("failed to fetch") ||
    message.includes("could not be loaded") ||
    message.includes("broker") ||
    message.includes("fetch")
  ) {
    return "Could not reach the GitHub sign-in server. Check your connection and broker deployment.";
  }
  if (
    message.includes("identity") ||
    message.includes("authorization page") ||
    message.includes("response url") ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("message port") ||
    message.includes("receiving end")
  ) {
    return "The browser could not complete GitHub sign-in. Reload the extension and try again.";
  }
  return "GitHub sign-in failed. Check the extension background console for details and try again.";
}

export function getOAuthErrorLogDetail(error: unknown): string {
  const detail =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "Unknown OAuth error";

  return detail
    .replace(
      /\b(access_token|refresh_token|token|code|code_verifier|verifier|state|client_secret)=([^&\s]+)/gi,
      "$1=[redacted]",
    )
    .replace(/https?:\/\/[^\s"'<>]+/gi, (url) => {
      try {
        const parsed = new URL(url);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return "[redacted URL]";
      }
    });
}
