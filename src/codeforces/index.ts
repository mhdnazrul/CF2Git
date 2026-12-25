import type { Submission } from "../shared/types/codeforces";

export function isSupportedCodeforcesUrl(value: string | undefined): boolean {
  if (!value) return false;

  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.hostname === "codeforces.com"
    );
  } catch {
    return false;
  }
}

export function generateSubmissionUrl(sub: Submission): string {
  const { id: submissionId, contestId } = sub;

  if (typeof contestId === "number" && contestId >= 100_000) {
    console.log(
      `CF2Git: Gym submission ${submissionId} (contest ${contestId})`
    );
    return `https://codeforces.com/gym/${contestId}/submission/${submissionId}`;
  }

  console.log(
    `CF2Git: Contest submission ${submissionId} (contest ${contestId ?? "n/a"})`
  );
  return `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;
}

interface RssEntry {
  title: string;
  link: string;
  description: string;
  creationTimeSeconds?: number;
}

function decodeXmlText(value: string): string {
  const text = value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "");

  return text.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity, token: string) => {
      const namedEntities: Record<string, string> = {
        amp: "&",
        lt: "<",
        gt: ">",
        quot: '"',
        apos: "'",
      };
      const lowerToken = token.toLowerCase();
      if (lowerToken in namedEntities) return namedEntities[lowerToken];
      const codePoint = lowerToken.startsWith("#x")
        ? Number.parseInt(lowerToken.slice(2), 16)
        : Number.parseInt(lowerToken.slice(1), 10);
      try {
        return Number.isInteger(codePoint) ? String.fromCodePoint(codePoint) : entity;
      } catch {
        return entity;
      }
    },
  );
}

function readXmlElement(block: string, name: string): string {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp(
      `<((?:[\\w.-]+:)?${escapedName})\\b[^>]*>([\\s\\S]*?)<\\/\\1\\s*>`,
      "i",
    ),
  );
  return match ? decodeXmlText(match[2]) : "";
}

function readXmlLink(block: string): string {
  const links = Array.from(
    block.matchAll(
      /<((?:[\w.-]+:)?link)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1\s*>)/gi,
    ),
  );
  const parsedLinks = links.map((match) => {
    const attributes: Record<string, string> = {};
    for (const attribute of match[2].matchAll(
      /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
    )) {
      attributes[attribute[1].toLowerCase()] = decodeXmlText(
        attribute[2] ?? attribute[3] ?? "",
      );
    }
    return {
      relation: attributes["rel"]?.toLowerCase() ?? "",
      href: attributes["href"] ?? "",
      text: decodeXmlText(match[3] ?? ""),
    };
  });
  const preferred =
    parsedLinks.find((link) => link.relation === "alternate") ??
    parsedLinks[0];
  return preferred?.href || preferred?.text || "";
}

function readPublishedTimestamp(block: string): number | undefined {
  const publishedAt =
    readXmlElement(block, "pubDate") ||
    readXmlElement(block, "published") ||
    readXmlElement(block, "updated");
  const timestamp = Date.parse(publishedAt);
  return Number.isFinite(timestamp) ? Math.floor(timestamp / 1000) : undefined;
}

function parseRssEntries(entries: RssEntry[]): Submission[] {
  const submissions: Submission[] = [];

  for (const entry of entries) {
    const statusMatch = entry.description.match(/status\s*[:=]\s*(OK|WRONG)/i);
    const verdict = statusMatch && statusMatch[1].toUpperCase() === "OK" ? "OK" : "";

    if (verdict !== "OK") continue;

    const submissionMatch = entry.link.match(
      /\/(gym|contest)\/(\d+)\/submission\/(\d+)/
    );
    if (!submissionMatch) continue;

    const contestId = parseInt(submissionMatch[2], 10);
    const submissionId = parseInt(submissionMatch[3], 10);

    const problemMatch = entry.title.match(/(\w+)\s*[-–]\s*(.+?)\s*\[/i);
    const problemIndex = problemMatch ? problemMatch[1].trim() : "";
    const problemName = problemMatch
      ? problemMatch[2].trim()
      : entry.title.slice(0, 50);

    const langMatch = entry.title.match(/\[([^\]]+)\]\s*$/);
    const language = langMatch ? langMatch[1].trim() : "Unknown";

    if (submissionId && problemIndex) {
      submissions.push({
        id: submissionId,
        contestId,
        verdict: "OK",
        programmingLanguage: language,
        ...(entry.creationTimeSeconds !== undefined
          ? { creationTimeSeconds: entry.creationTimeSeconds }
          : {}),
        problem: {
          index: problemIndex,
          name: problemName,
        },
      });
    }
  }

  return submissions;
}

function parseRssFeed(xmlText: string): Submission[] | null {
  try {
    if (!/<(?:[\w.-]+:)?(?:rss|feed)\b/i.test(xmlText)) return null;

    const elements = Array.from(
      xmlText.matchAll(
        /<((?:[\w.-]+:)?(?:item|entry))\b[^>]*>([\s\S]*?)<\/\1\s*>/gi,
      ),
    );
    const entries: RssEntry[] = elements.map((match) => {
      const block = match[2];
      return {
        title: readXmlElement(block, "title"),
        link: readXmlLink(block),
        description:
          readXmlElement(block, "description") ||
          readXmlElement(block, "summary"),
        creationTimeSeconds: readPublishedTimestamp(block),
      };
    });

    return parseRssEntries(entries);
  } catch (e) {
    console.warn(
      `CF2Git: [RSS] Parse exception: ${e instanceof Error ? e.message : String(e)}`
    );
    return null;
  }
}

export async function fetchRssFeed(
  handle: string,
  onBlock?: (reason: string) => void,
): Promise<Submission[] | null> {
  const feedUrls = [
    `https://codeforces.com/rss/submissions/user/${encodeURIComponent(handle)}`,
    `https://codeforces.com/atom/user/${encodeURIComponent(
      handle
    )}/submissions`,
  ];
  let notFoundFeeds = 0;

  for (let i = 0; i < feedUrls.length; i++) {
    const feedUrl = feedUrls[i];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await fetch(feedUrl, {
          method: "GET",
          headers: { "Cache-Control": "no-cache" },
          signal: controller.signal,
        });

        if (res.status === 404) {
          notFoundFeeds++;
          continue;
        }

        if (res.status === 403 || res.status === 429) {
          const reason = `RSS Tier 2 HTTP ${res.status}`;
          console.warn(
            `CF2Git: [RSS Tier 2] ${reason}; activating cooldown.`,
          );
          onBlock?.(reason);
          return null;
        }

        if (!res.ok) {
          console.warn(
            `CF2Git: [RSS Tier 2] HTTP ${res.status} from ${feedUrl}`
          );
          continue;
        }

        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html")) {
          const reason = "RSS Tier 2 returned a Cloudflare HTML challenge";
          console.warn(`CF2Git: [RSS Tier 2] ${reason}; activating cooldown.`);
          onBlock?.(reason);
          return null;
        }
        if (!contentType.includes("xml") && !contentType.includes("atom")) {
          console.warn(
            `CF2Git: [RSS Tier 2] Unexpected Content-Type: ${contentType}`
          );
          continue;
        }

        const xmlText = await res.text();
        if (!xmlText.trim()) {
          console.warn(
            `CF2Git: [RSS Tier 2] Empty response from ${feedUrl}`
          );
          continue;
        }

        const submissions = parseRssFeed(xmlText);
        if (submissions === null) {
          console.warn(
            `CF2Git: [RSS Tier 2] Invalid RSS/Atom response from ${feedUrl}`
          );
          continue;
        }

        console.log(
          `CF2Git: [RSS Tier 2] SUCCESS. Parsed ${submissions.length} accepted submission(s).`
        );
        return submissions;
      } finally {
        clearTimeout(timer);
      }
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === "AbortError") {
        console.warn(
          `CF2Git: [RSS Tier 2] Feed fetch timed out for ${feedUrl}`
        );
      } else {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(
          `CF2Git: [RSS Tier 2] Fetch/parse error from ${feedUrl}: ${msg}`
        );
      }
    }
  }

  if (notFoundFeeds === feedUrls.length) {
    console.info(
      "CF2Git: [RSS Tier 2] RSS and Atom feeds are unavailable (HTTP 404).",
    );
  }

  return null;
}

export function isAcceptedSubmission(sub: Submission): boolean {
  return sub.verdict === "OK";
}

export function getProblemId(sub: Submission): string {
  const contestId = sub.contestId != null ? sub.contestId.toString() : "";
  return contestId ? `${contestId}${sub.problem.index}` : sub.problem.index;
}

export function createApiUrl(handle: string): string {
  return `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=30`;
}
