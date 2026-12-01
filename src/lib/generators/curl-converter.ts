export interface ParsedCurl {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
  auth: { user: string; pass: string } | null;
  /** curl options that were recognised or skipped but not converted into the output code. */
  ignored: string[];
}

export type ConvertTarget = "fetch" | "axios" | "python";

/**
 * Reads a bash ANSI-C string such as $'{"a":"it\'s","b":"line1\nline2"}' starting at the opening
 * quote (index of the ' after the $). Chrome's "Copy as cURL (bash)" uses this form whenever a value
 * contains a quote, a line break or a non-ASCII character. Returns the decoded text and the index
 * just after the closing quote.
 */
function readAnsiCString(input: string, start: number): { text: string; next: number } {
  let i = start + 1;
  let text = "";
  const n = input.length;
  const simple: Record<string, string> = {
    n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", v: "\v",
    "\\": "\\", "'": "'", '"': '"', "?": "?",
  };
  while (i < n && input[i] !== "'") {
    const ch = input[i];
    if (ch !== "\\" || i + 1 >= n) {
      text += ch;
      i++;
      continue;
    }
    const esc = input[i + 1];
    if (esc in simple) {
      text += simple[esc];
      i += 2;
    } else if (esc === "x") {
      const hex = /^[0-9a-fA-F]{1,2}/.exec(input.slice(i + 2, i + 4));
      if (hex) {
        text += String.fromCharCode(parseInt(hex[0], 16));
        i += 2 + hex[0].length;
      } else {
        text += "\\x";
        i += 2;
      }
    } else if (esc === "u" || esc === "U") {
      const maxLen = esc === "u" ? 4 : 8;
      const hex = new RegExp("^[0-9a-fA-F]{1," + maxLen + "}").exec(input.slice(i + 2, i + 2 + maxLen));
      const code = hex ? parseInt(hex[0], 16) : NaN;
      if (hex && code <= 0x10ffff) {
        text += String.fromCodePoint(code);
        i += 2 + hex[0].length;
      } else {
        text += "\\" + esc;
        i += 2;
      }
    } else if (/[0-7]/.test(esc)) {
      const oct = /^[0-7]{1,3}/.exec(input.slice(i + 1, i + 4))![0];
      text += String.fromCharCode(parseInt(oct, 8) & 0xff);
      i += 1 + oct.length;
    } else {
      text += "\\" + esc;
      i += 2;
    }
  }
  return { text, next: i + 1 };
}

/** Tokenizes a shell-style command line, respecting single/double quotes, $'...' strings and backslash escapes. */
function tokenizeShellLike(input: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    while (i < n && /\s/.test(input[i])) i++;
    if (i >= n) break;

    let token = "";
    let sawAnyChar = false;
    while (i < n && !/\s/.test(input[i])) {
      sawAnyChar = true;
      const ch = input[i];
      if (ch === "$" && input[i + 1] === "'") {
        const ansi = readAnsiCString(input, i + 1);
        token += ansi.text;
        i = ansi.next;
      } else if (ch === "'") {
        i++;
        while (i < n && input[i] !== "'") {
          token += input[i];
          i++;
        }
        i++; // skip closing quote
      } else if (ch === '"') {
        i++;
        while (i < n && input[i] !== '"') {
          if (input[i] === "\\" && i + 1 < n && '"\\$`'.includes(input[i + 1])) {
            token += input[i + 1];
            i += 2;
          } else {
            token += input[i];
            i++;
          }
        }
        i++;
      } else if (ch === "\\" && i + 1 < n) {
        token += input[i + 1];
        i += 2;
      } else {
        token += ch;
        i++;
      }
    }
    if (sawAnyChar) tokens.push(token);
  }

  return tokens;
}

const NO_VALUE_FLAGS = new Set([
  "-G", "--get",
  "-k", "--insecure",
  "--compressed",
  "-s", "--silent",
  "-L", "--location",
  "-v", "--verbose",
  "-i", "--include",
  "-#", "--progress-bar",
  "-f", "--fail",
  "-N", "--no-buffer",
  "-S", "--show-error",
  "-g", "--globoff",
  "--http1.1", "--http2",
  "-4", "-6",
]);

/** Options that take a value but have no equivalent in the generated code. Their value must not be mistaken for the URL. */
const VALUE_FLAGS = new Set([
  "-o", "--output", "-m", "--max-time", "--connect-timeout", "-x", "--proxy", "--proxy-user", "-U",
  "--retry", "--retry-delay", "--retry-max-time", "--max-redirs", "-w", "--write-out",
  "-T", "--upload-file", "--cacert", "-E", "--cert", "--key", "-K", "--config", "--resolve",
  "--interface", "-r", "--range", "-C", "--continue-at", "--limit-rate", "-F", "--form", "--form-string",
  "-c", "--cookie-jar", "-D", "--dump-header", "--oauth2-bearer", "-y", "--speed-time", "-Y", "--speed-limit",
]);

/** Options that don't change the request, so they are skipped without a note. */
const COSMETIC_FLAGS = new Set([
  "-s", "--silent", "-v", "--verbose", "-#", "--progress-bar", "-N", "--no-buffer",
  "--compressed", "-i", "--include", "-f", "--fail",
  "-S", "--show-error", "-g", "--globoff", "--http1.1", "--http2", "-4", "-6",
]);

/** Single-letter options that take no value / take a value, used to split forms such as -sSL or -XPOST. */
const SHORT_NO_VALUE = new Set(["G", "k", "s", "S", "L", "v", "i", "f", "N", "I", "g", "#"]);
const SHORT_WITH_VALUE = new Set([
  "X", "H", "d", "u", "b", "A", "e", "o", "T", "m", "F", "c", "D", "w", "x", "E", "K", "U", "C", "r", "Y", "y",
]);

/**
 * Splits combined short options into separate tokens: "-sSL" becomes -s -S -L, and "-XPOST" or
 * "-H'Accept: x'" become the option followed by its value. Returns null when the token isn't made of
 * options this tool knows, so it is reported as unrecognised instead.
 */
function expandShortOptions(token: string): string[] | null {
  if (token.length < 3 || token[0] !== "-" || token[1] === "-") return null;
  const letters = Array.from(token.slice(1));
  const out: string[] = [];
  for (let idx = 0; idx < letters.length; idx++) {
    const letter = letters[idx];
    if (SHORT_NO_VALUE.has(letter)) {
      out.push("-" + letter);
    } else if (SHORT_WITH_VALUE.has(letter)) {
      out.push("-" + letter);
      const rest = letters.slice(idx + 1).join("");
      if (rest) out.push(rest);
      return out;
    } else {
      return null;
    }
  }
  return out;
}

function urlEncodeLikeCurl(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

/** Applies curl's --data-urlencode rules to name=content, =content or content (name@file is left as typed). */
function dataUrlencode(part: string): string {
  const eq = part.indexOf("=");
  if (eq === -1) return urlEncodeLikeCurl(part);
  if (eq === 0) return urlEncodeLikeCurl(part.slice(1));
  return part.slice(0, eq) + "=" + urlEncodeLikeCurl(part.slice(eq + 1));
}

function looksLikeAddress(token: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(token) || /^(localhost|\d{1,3}(\.\d{1,3}){3}|[\w-]+(\.[\w-]+)+)(:\d+)?([/?#].*)?$/i.test(token);
}

/** Parses a curl command string into method, URL, headers, body, and basic auth. Returns null if no URL is found. */
export function parseCurl(raw: string): ParsedCurl | null {
  const cleaned = raw.trim().replace(/\\\r?\n/g, " ");
  if (!cleaned) return null;

  const tokens = tokenizeShellLike(cleaned);
  if (tokens.length === 0) return null;

  let i = tokens[0] === "curl" ? 1 : 0;

  let explicitUrl = "";
  const positionals: string[] = [];
  const ignored: string[] = [];
  const note = (flag: string) => {
    if (!ignored.includes(flag)) ignored.push(flag);
  };
  let isHead = false;
  let method: string | null = null;
  const headers: [string, string][] = [];
  const dataParts: string[] = [];
  let auth: { user: string; pass: string } | null = null;
  let useGet = false;
  let jsonFlag = false;
  let sawForm = false;
  let sawUpload = false;

  while (i < tokens.length) {
    const t = tokens[i];

    const expanded = expandShortOptions(t);
    if (expanded) {
      tokens.splice(i, 1, ...expanded);
      continue;
    }

    if (t === "-X" || t === "--request") {
      method = tokens[i + 1] ?? method;
      i += 2;
      continue;
    }
    if (t === "-H" || t === "--header") {
      const raw = tokens[i + 1] ?? "";
      const idx = raw.indexOf(":");
      if (idx > -1) headers.push([raw.slice(0, idx).trim(), raw.slice(idx + 1).trim()]);
      i += 2;
      continue;
    }
    if (t === "-d" || t === "--data" || t === "--data-raw" || t === "--data-binary" || t === "--data-ascii") {
      const value = tokens[i + 1] ?? "";
      // Only --data-raw sends an "@" literally; the others read a file (or stdin), which can't be done here.
      if (t !== "--data-raw" && value.startsWith("@")) note(`${t} ${value}`);
      dataParts.push(value);
      i += 2;
      continue;
    }
    if (t === "--data-urlencode") {
      const value = tokens[i + 1] ?? "";
      if (/^[^=]*@/.test(value)) note(`${t} ${value}`);
      dataParts.push(dataUrlencode(value));
      i += 2;
      continue;
    }
    if (t === "--json") {
      dataParts.push(tokens[i + 1] ?? "");
      jsonFlag = true;
      i += 2;
      continue;
    }
    if (t === "-I" || t === "--head") {
      isHead = true;
      i += 1;
      continue;
    }
    if (t === "-u" || t === "--user") {
      const val = tokens[i + 1] ?? "";
      const idx = val.indexOf(":");
      auth = idx > -1 ? { user: val.slice(0, idx), pass: val.slice(idx + 1) } : { user: val, pass: "" };
      i += 2;
      continue;
    }
    if (t === "-b" || t === "--cookie") {
      const value = tokens[i + 1] ?? "";
      // Without an "=", curl treats the value as the name of a cookie file to read.
      if (value.includes("=")) headers.push(["Cookie", value]);
      else note(`${t} ${value}`);
      i += 2;
      continue;
    }
    if (t === "-A" || t === "--user-agent") {
      headers.push(["User-Agent", tokens[i + 1] ?? ""]);
      i += 2;
      continue;
    }
    if (t === "-e" || t === "--referer") {
      headers.push(["Referer", tokens[i + 1] ?? ""]);
      i += 2;
      continue;
    }
    if (t === "--url") {
      explicitUrl = tokens[i + 1] ?? explicitUrl;
      i += 2;
      continue;
    }
    if (t === "-G" || t === "--get") {
      useGet = true;
      i += 1;
      continue;
    }
    if (NO_VALUE_FLAGS.has(t)) {
      if (!COSMETIC_FLAGS.has(t)) note(t);
      i += 1;
      continue;
    }
    if (VALUE_FLAGS.has(t)) {
      note(t);
      if (t === "-F" || t === "--form" || t === "--form-string") sawForm = true;
      if (t === "-T" || t === "--upload-file") sawUpload = true;
      i += 2;
      continue;
    }
    if (t.startsWith("-") && t.length > 1) {
      // Unrecognised option: skip only the option itself and report it. If it takes a value, the
      // address is still found below because we pick the token that looks like a URL.
      note(t);
      i += 1;
      continue;
    }

    positionals.push(t);
    i += 1;
  }

  let url =
    explicitUrl ||
    positionals.find((p) => /^[a-z][a-z0-9+.-]*:\/\//i.test(p)) ||
    positionals.find(looksLikeAddress) ||
    positionals[0] ||
    "";

  if (!url) return null;

  // curl assumes http:// when the address has no scheme; generated code needs the full address.
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = "http://" + url;

  if (jsonFlag) {
    if (!hasHeader(headers, "content-type")) headers.push(["Content-Type", "application/json"]);
    if (!hasHeader(headers, "accept")) headers.push(["Accept", "application/json"]);
  }

  let body: string | null = dataParts.length > 0 ? dataParts.join("&") : null;

  if (useGet && body) {
    const sep = url.includes("?") ? "&" : "?";
    url = url + sep + body;
    body = null;
  }

  // Any -d (even an empty one) or -F makes curl send a POST; -T makes it a PUT.
  const defaultMethod = isHead ? "HEAD" : body !== null || sawForm ? "POST" : sawUpload ? "PUT" : "GET";
  const finalMethod = (method ?? defaultMethod).toUpperCase();

  return { method: finalMethod, url, headers, body, auth, ignored };
}

function hasHeader(headers: [string, string][], name: string): boolean {
  const lower = name.toLowerCase();
  return headers.some(([key]) => key.toLowerCase() === lower);
}

/** Base64 of the UTF-8 bytes of the text (what curl sends), safe for any character, not only Latin-1. */
function base64Encode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

export function toFetch(parsed: ParsedCurl): string {
  const headerEntries: [string, string][] = [...parsed.headers];
  if (parsed.body !== null && !hasHeader(headerEntries, "content-type")) {
    headerEntries.push(["Content-Type", "application/x-www-form-urlencoded"]);
  }
  if (parsed.auth) {
    headerEntries.push(["Authorization", `Basic ${base64Encode(`${parsed.auth.user}:${parsed.auth.pass}`)}`]);
  }

  const lines: string[] = [];
  lines.push(`fetch(${JSON.stringify(parsed.url)}, {`);
  lines.push(`  method: ${JSON.stringify(parsed.method)},`);
  if (headerEntries.length > 0) {
    lines.push(`  headers: {`);
    for (const [key, value] of headerEntries) {
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
    }
    lines.push(`  },`);
  }
  if (parsed.body) {
    lines.push(`  body: ${JSON.stringify(parsed.body)},`);
  }
  lines.push(`});`);

  return lines.join("\n");
}

export function toAxios(parsed: ParsedCurl): string {
  const headerEntries: [string, string][] = [...parsed.headers];
  if (parsed.body !== null && !hasHeader(headerEntries, "content-type")) {
    headerEntries.push(["Content-Type", "application/x-www-form-urlencoded"]);
  }

  const lines: string[] = [];
  lines.push(`axios({`);
  lines.push(`  method: ${JSON.stringify(parsed.method.toLowerCase())},`);
  lines.push(`  url: ${JSON.stringify(parsed.url)},`);
  if (headerEntries.length > 0) {
    lines.push(`  headers: {`);
    for (const [key, value] of headerEntries) {
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
    }
    lines.push(`  },`);
  }
  if (parsed.body) {
    lines.push(`  data: ${JSON.stringify(parsed.body)},`);
  }
  if (parsed.auth) {
    lines.push(`  auth: {`);
    lines.push(`    username: ${JSON.stringify(parsed.auth.user)},`);
    lines.push(`    password: ${JSON.stringify(parsed.auth.pass)},`);
    lines.push(`  },`);
  }
  lines.push(`});`);

  return lines.join("\n");
}

/** A Python string literal. Line breaks, tabs and other control characters are escaped so the literal stays on one line. */
function pyStr(value: string): string {
  const escaped = value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, (c) => "\\x" + c.charCodeAt(0).toString(16).padStart(2, "0"));
  return `"${escaped}"`;
}

export function toPython(parsed: ParsedCurl): string {
  const headerEntries: [string, string][] = [...parsed.headers];
  if (parsed.body !== null && !hasHeader(headerEntries, "content-type")) {
    headerEntries.push(["Content-Type", "application/x-www-form-urlencoded"]);
  }

  // The requests library can only send Latin-1 characters in basic auth; anything else needs a manual header.
  const authNeedsUtf8 = parsed.auth !== null && /[^\u0000-\u00ff]/.test(`${parsed.auth.user}:${parsed.auth.pass}`);

  const args: string[] = [pyStr(parsed.url)];
  if (headerEntries.length > 0 || authNeedsUtf8) {
    const headerLines = headerEntries.map(([key, value]) => `        ${pyStr(key)}: ${pyStr(value)},`);
    if (parsed.auth && authNeedsUtf8) {
      const credentials = pyStr(`${parsed.auth.user}:${parsed.auth.pass}`);
      headerLines.push(
        `        "Authorization": "Basic " + base64.b64encode(${credentials}.encode("utf-8")).decode("ascii"),`
      );
    }
    args.push(`    headers={\n${headerLines.join("\n")}\n    }`);
  }
  if (parsed.body) {
    args.push(`    data=${pyStr(parsed.body)}`);
  }
  if (parsed.auth && !authNeedsUtf8) {
    args.push(`    auth=(${pyStr(parsed.auth.user)}, ${pyStr(parsed.auth.pass)})`);
  }

  const methodFn = parsed.method.toLowerCase();
  const lines = ["import requests", ...(authNeedsUtf8 ? ["import base64"] : []), "", `response = requests.${methodFn}(`];
  args.forEach((arg, idx) => {
    lines.push(idx === 0 ? `    ${arg},` : `${arg},`);
  });
  lines.push(")");
  lines.push("", "print(response.status_code)", "print(response.text)");

  return lines.join("\n");
}

export function convert(parsed: ParsedCurl, target: ConvertTarget): string {
  if (target === "fetch") return toFetch(parsed);
  if (target === "axios") return toAxios(parsed);
  return toPython(parsed);
}

export const sampleCurl = `curl -X POST https://api.example.com/v1/orders \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer sk_live_51H8x" \\
  -d '{"item_id": "sku_1029", "quantity": 2}'`;
