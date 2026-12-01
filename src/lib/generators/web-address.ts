/**
 * Reads what a person typed as a web address. A full http:// or https:// address is used as it is. An
 * address with no scheme (example.com/page) gets https://. Anything that is not a web page, such as
 * mailto:, javascript:, data:, ftp:// or file://, is rejected instead of being turned into a nonsense link.
 */
export function toWebUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  const withSlashes = /^([a-z][a-z0-9+.-]*):\/\//i.exec(trimmed);
  if (withSlashes) {
    if (!/^https?$/i.test(withSlashes[1])) return null;
  } else if (/^(?:mailto|javascript|data|tel|sms|file|about|blob|ws|wss):/i.test(trimmed)) {
    return null;
  } else {
    candidate = `https://${trimmed}`;
  }

  try {
    const url = new URL(candidate);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "" ? url : null;
  } catch {
    return null;
  }
}
