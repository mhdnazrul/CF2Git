export interface InjectedFetchResult {
  ok: boolean;
  status: number;
  body: unknown;
  isHtml: boolean;
  error?: string;
}

const FETCH_TIMEOUT_MS = 15_000;

export async function fetchSubmissions(url: string): Promise<InjectedFetchResult> {
  if (typeof url !== "string" || !url.trim()) {
    return {
      ok: false,
      status: 0,
      body: null,
      isHtml: false,
      error: "Invalid API URL",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "GET",
      credentials: "include",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const isHtml = contentType.includes("text/html");

    if (!res.ok) {
      return { ok: false, status: res.status, body: null, isHtml };
    }

    if (isHtml) {
      return { ok: false, status: res.status, body: null, isHtml: true };
    }

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      return {
        ok: false,
        status: res.status,
        body: null,
        isHtml: false,
        error: controller.signal.aborted
          ? "Request timed out"
          : "JSON parse failed",
      };
    }

    return { ok: true, status: res.status, body, isHtml: false };
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      return { ok: false, status: 0, body: null, isHtml: false, error: "Request timed out" };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 0, body: null, isHtml: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
