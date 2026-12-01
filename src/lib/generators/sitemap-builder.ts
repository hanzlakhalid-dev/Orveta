export type ChangeFreq = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export const changeFreqOptions: ChangeFreq[] = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"];

export interface SitemapEntry {
  id: string;
  url: string;
  lastmod: string;
  changefreq: ChangeFreq;
  priority: number;
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 9);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A sitemap may only list web pages: the address must be a full http:// or https:// URL. */
export function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname !== "";
  } catch {
    return false;
  }
}

/**
 * The address as it should appear in the file: spaces and other special characters are percent-encoded,
 * the host is lower-cased (non-English domain names become their xn-- form) and a bare domain gets "/".
 */
export function normalizeSitemapUrl(url: string): string | null {
  if (!isValidUrl(url)) return null;
  return new URL(url.trim()).href;
}

/** A date the sitemap format accepts: YYYY, YYYY-MM, YYYY-MM-DD or a full date and time with a time zone. */
export function isValidLastmod(value: string): boolean {
  const v = value.trim();
  const dateOnly = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(v);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    if (m !== undefined && (Number(m) < 1 || Number(m) > 12)) return false;
    if (d !== undefined) {
      const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
      return date.getUTCFullYear() === Number(y) && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
    }
    return true;
  }
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
}

/** The sitemap format allows priorities from 0.0 to 1.0. */
export function clampPriority(priority: number): number {
  if (!Number.isFinite(priority)) return 0.5;
  return Math.min(1, Math.max(0, priority));
}

/** The most addresses one sitemap file may hold. */
export const SITEMAP_URL_LIMIT = 50000;

export interface SitemapSummary {
  /** Addresses that will be written to the file. */
  included: number;
  /** Entries that are not full http:// or https:// web addresses. */
  invalid: number;
  /** Entries that repeat an address already listed. */
  duplicates: number;
  /** Entries with a last-modified date the format doesn't accept (the date is left out). */
  badLastmod: number;
  /** The different sites (host names) among the included addresses. */
  hosts: string[];
  overLimit: boolean;
}

export function summarizeSitemap(entries: SitemapEntry[]): SitemapSummary {
  const seen = new Set<string>();
  const hosts = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  let badLastmod = 0;
  for (const e of entries) {
    const href = normalizeSitemapUrl(e.url);
    if (!href) {
      invalid++;
      continue;
    }
    if (seen.has(href)) {
      duplicates++;
      continue;
    }
    seen.add(href);
    hosts.add(new URL(href).host);
    if (e.lastmod && !isValidLastmod(e.lastmod)) badLastmod++;
  }
  return { included: seen.size, invalid, duplicates, badLastmod, hosts: [...hosts], overLimit: seen.size > SITEMAP_URL_LIMIT };
}

/** Heuristic: shallower URLs (closer to the root) get higher priority and more frequent change assumptions. */
export function autoAssign(url: string): { changefreq: ChangeFreq; priority: number } {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length === 0) return { changefreq: "weekly", priority: 1.0 };
    if (segments.length === 1) return { changefreq: "weekly", priority: 0.8 };
    if (segments.length === 2) return { changefreq: "monthly", priority: 0.6 };
    return { changefreq: "monthly", priority: 0.5 };
  } catch {
    return { changefreq: "monthly", priority: 0.5 };
  }
}

export function newEntryFromUrl(url: string): SitemapEntry {
  const auto = autoAssign(url);
  return { id: randomId(), url: url.trim(), lastmod: today(), ...auto };
}

export function parseUrlList(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Builds the sitemap file. Returns an empty string when there is no valid web address to list. */
export function buildSitemapXml(entries: SitemapEntry[]): string {
  const seen = new Set<string>();
  const blocks: string[] = [];
  for (const e of entries) {
    const href = normalizeSitemapUrl(e.url);
    if (!href || seen.has(href)) continue;
    seen.add(href);
    const lastmod = e.lastmod && isValidLastmod(e.lastmod) ? `\n    <lastmod>${escapeXml(e.lastmod.trim())}</lastmod>` : "";
    blocks.push(
      `  <url>\n    <loc>${escapeXml(href)}</loc>${lastmod}\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${clampPriority(e.priority).toFixed(1)}</priority>\n  </url>`
    );
  }
  if (blocks.length === 0) return "";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${blocks.join("\n")}\n</urlset>`;
}

export const sampleUrls = ["https://example.com/", "https://example.com/pricing", "https://example.com/blog/how-it-works"].join(
  "\n"
);
