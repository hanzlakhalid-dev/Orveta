export type CspDirectiveKey =
  | "default-src"
  | "script-src"
  | "style-src"
  | "img-src"
  | "font-src"
  | "connect-src"
  | "frame-src"
  | "media-src"
  | "object-src";

export const cspDirectiveLabels: Record<CspDirectiveKey, string> = {
  "default-src": "default-src (fallback for all types)",
  "script-src": "script-src (JavaScript)",
  "style-src": "style-src (CSS)",
  "img-src": "img-src (images)",
  "font-src": "font-src (web fonts)",
  "connect-src": "connect-src (fetch/XHR/WebSocket)",
  "frame-src": "frame-src (iframes)",
  "media-src": "media-src (audio/video)",
  "object-src": "object-src (plugins/embeds)",
};

export const cspDirectiveOrder: CspDirectiveKey[] = [
  "default-src",
  "script-src",
  "style-src",
  "img-src",
  "font-src",
  "connect-src",
  "frame-src",
  "media-src",
  "object-src",
];

export type SourceKeyword = "'self'" | "'none'" | "'unsafe-inline'" | "'unsafe-eval'" | "data:" | "https:";

export const sourceKeywordOptions: { value: SourceKeyword; label: string; caution?: boolean }[] = [
  { value: "'self'", label: "'self' — same origin only" },
  { value: "'none'", label: "'none' — block entirely" },
  { value: "data:", label: "data: — inline data URIs" },
  { value: "https:", label: "https: — any HTTPS origin" },
  { value: "'unsafe-inline'", label: "'unsafe-inline' — allow inline code", caution: true },
  { value: "'unsafe-eval'", label: "'unsafe-eval' — allow eval()", caution: true },
];

export interface DirectiveConfig {
  keywords: SourceKeyword[];
  customDomains: string;
}

export type CspConfig = Record<CspDirectiveKey, DirectiveConfig>;

export function defaultCspConfig(): CspConfig {
  const config = {} as CspConfig;
  for (const key of cspDirectiveOrder) {
    config[key] = { keywords: key === "default-src" ? ["'self'"] : [], customDomains: "" };
  }
  config["script-src"] = { keywords: ["'self'"], customDomains: "" };
  config["style-src"] = { keywords: ["'self'"], customDomains: "" };
  config["img-src"] = { keywords: ["'self'", "data:"], customDomains: "" };
  config["font-src"] = { keywords: ["'self'"], customDomains: "" };
  config["connect-src"] = { keywords: ["'self'"], customDomains: "" };
  config["object-src"] = { keywords: ["'none'"], customDomains: "" };
  return config;
}

function parseCustomDomains(raw: string): string[] {
  return raw
    // A semicolon would end the directive and start a new one, so it is treated like a space.
    .split(/[\s,;]+/)
    .map((d) => d.trim())
    .filter(Boolean);
}

export interface CspWarning {
  directive: CspDirectiveKey;
  message: string;
}

const KEYWORD_SOURCE = /^'(?:self|none|unsafe-inline|unsafe-eval|strict-dynamic|unsafe-hashes|wasm-unsafe-eval|report-sample|unsafe-allow-redirects)'$/;
const NONCE_OR_HASH_SOURCE = /^'(?:nonce|sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+'$/;
const DIRECTIVE_NAME =
  /^(?:[a-z]+-src(?:-elem|-attr)?|frame-ancestors|base-uri|form-action|report-uri|report-to|sandbox|upgrade-insecure-requests|navigate-to|require-trusted-types-for|trusted-types)$/i;
const SCHEME_SOURCE = /^[a-z][a-z0-9+.-]*:$/i;
const HOST_SOURCE = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::(?:\d+|\*))?(?:\/\S*)?$/i;

/** True when the text has the shape of a CSP source: a keyword in quotes, a nonce or hash, a scheme, * or a host. */
export function looksLikeCspSource(source: string): boolean {
  // A directive name pasted into the source box (script-src, frame-ancestors) is not a source.
  if (DIRECTIVE_NAME.test(source)) return false;
  return (
    source === "*" ||
    KEYWORD_SOURCE.test(source) ||
    NONCE_OR_HASH_SOURCE.test(source) ||
    SCHEME_SOURCE.test(source) ||
    HOST_SOURCE.test(source)
  );
}

export function buildCspHeader(config: CspConfig): { header: string; warnings: CspWarning[] } {
  const parts: string[] = [];
  const warnings: CspWarning[] = [];

  for (const key of cspDirectiveOrder) {
    const directive = config[key];
    const domains = parseCustomDomains(directive.customDomains);
    const sources = [...directive.keywords, ...domains];
    if (sources.length === 0) continue;

    if (directive.keywords.includes("'unsafe-inline'")) {
      warnings.push({ directive: key, message: `${key} allows 'unsafe-inline' — this significantly weakens XSS protection.` });
    }
    if (directive.keywords.includes("'unsafe-eval'")) {
      warnings.push({ directive: key, message: `${key} allows 'unsafe-eval' — avoid unless a dependency truly requires it.` });
    }
    if (directive.keywords.includes("'none'") && sources.length > 1) {
      warnings.push({ directive: key, message: `${key} combines 'none' with other sources — 'none' should be used alone.` });
    }

    // Sources that weaken a policy more than a typical choice does.
    const isScriptLike = key === "default-src" || key === "script-src" || key === "object-src";
    if (sources.includes("*")) {
      warnings.push({ directive: key, message: `${key} allows any source (*). This removes the protection for this directive.` });
    }
    if (isScriptLike && sources.includes("data:")) {
      warnings.push({ directive: key, message: `${key} allows data: — an attacker can run script or load plugins from a data: address. Use data: only for images and fonts.` });
    }
    if (isScriptLike && sources.includes("https:")) {
      warnings.push({ directive: key, message: `${key} allows any https: address. That is much broader than listing the hosts you use.` });
    }
    if (sources.some((s) => s === "http:" || /^http:\/\//i.test(s))) {
      warnings.push({ directive: key, message: `${key} allows an unencrypted http: source. Use https: where you can.` });
    }
    for (const domain of domains) {
      if (!looksLikeCspSource(domain)) {
        warnings.push({ directive: key, message: `"${domain}" in ${key} doesn't look like a valid source (a host such as cdn.example.com, a scheme such as https:, or a keyword in quotes). Check it.` });
      }
    }

    parts.push(`${key} ${sources.join(" ")}`);
  }

  return { header: parts.join("; ") + (parts.length ? ";" : ""), warnings };
}
