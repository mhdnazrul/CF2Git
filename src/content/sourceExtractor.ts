export type SourceExtractionResult =
  | { status: "found"; source: string }
  | { status: "pending"; reason: "not-ready" | "cloudflare" | "empty" }
  | { status: "blocked"; reason: "login" };

export function extractSourceCode(): SourceExtractionResult {
  const title = document.title.toLowerCase();
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, "");
  const challengePresent =
    /^(just a moment|attention required)/i.test(document.title) ||
    document.querySelector(
      "#challenge-form, #cf-challenge-running, .cf-browser-verification, iframe[src*='challenges.cloudflare.com']",
    ) !== null;

  if (challengePresent) {
    return { status: "pending", reason: "cloudflare" };
  }

  const loginPage =
    /\/(enter|login)$/.test(path) ||
    document.querySelector("#enterForm, form[action*='/enter']") !== null ||
    (document.querySelector("input[type='password']") !== null &&
      /\b(log in|login|sign in)\b/i.test(title));

  if (loginPage) {
    return { status: "blocked", reason: "login" };
  }

  const selectors = [
    "#program-source-text",
    ".program-source",
    "pre.prettyprint",
    ".source-code",
    "#sourceCode",
    "div.source-code pre",
  ];
  let hasSourceContainer = false;

  for (const selector of selectors) {
    const element = document.querySelector(selector) as HTMLElement | null;
    if (!element) continue;

    hasSourceContainer = true;
    const source = element.innerText;
    if (source?.trim()) {
      return { status: "found", source };
    }
  }

  const preElements = Array.from(document.getElementsByTagName("pre"));
  if (preElements.length > 0) {
    const largest = preElements.reduce((a, b) =>
      (a.innerText?.length || 0) > (b.innerText?.length || 0) ? a : b,
    );
    if (largest.innerText?.trim().length && largest.innerText.trim().length > 100) {
      return { status: "found", source: largest.innerText };
    }
    hasSourceContainer = true;
  }

  return {
    status: "pending",
    reason: hasSourceContainer ? "empty" : "not-ready",
  };
}
