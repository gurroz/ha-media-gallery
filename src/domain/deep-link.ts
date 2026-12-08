export interface DeepLinkedPhoto {
  mediaContentId: string;
  parentMediaContentId: string;
}

const INVALID_PATH_CHARACTER = /[\\\u0000-\u001f\u007f\ufffd]/u;
const MEDIA_SOURCE_ROOT = /^media-source:\/\/[^/?#]+(?:\/[^?#]*)?$/u;
const INVALID_PERCENT_ESCAPE = /%(?![\da-f]{2})/iu;

/** Read the first photo query value while rejecting malformed URL escapes. */
export function photoQueryValue(search: string): string | null {
  const query = search.startsWith("?") ? search.slice(1) : search;
  for (const entry of query.split("&")) {
    const equals = entry.indexOf("=");
    const rawKey = equals >= 0 ? entry.slice(0, equals) : entry;
    let key: string;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/gu, " "));
    } catch {
      continue;
    }
    if (key !== "photo") continue;

    const rawValue = equals >= 0 ? entry.slice(equals + 1) : "";
    if (INVALID_PERCENT_ESCAPE.test(rawValue)) return null;
    return new URLSearchParams(`photo=${rawValue}`).get("photo");
  }
  return null;
}

function decodesToUnsafeSegment(segment: string): boolean {
  let decoded = segment;
  for (let depth = 0; depth < 10; depth += 1) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      // A literal percent sign is valid in a Media Source filename.
      return false;
    }
    if (next === decoded) return false;
    if (
      next === "." ||
      next === ".." ||
      next.includes("/") ||
      INVALID_PATH_CHARACTER.test(next)
    ) {
      return true;
    }
    decoded = next;
  }

  // Avoid passing unusually deep, repeatedly encoded input downstream.
  return decoded.includes("%");
}

/**
 * Convert a decoded `photo` query value into Media Source ids below the
 * configured card root. URLSearchParams is responsible for decoding the URL;
 * this function only accepts a relative, traversal-free path.
 */
export function deepLinkedPhoto(
  rootMediaContentId: string,
  relativePath: string | null
): DeepLinkedPhoto | null {
  const root = rootMediaContentId.trim().replace(/\/+$/u, "");
  if (!root || !MEDIA_SOURCE_ROOT.test(root) || !relativePath) return null;

  const segments = relativePath.split("/");
  if (
    segments.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        INVALID_PATH_CHARACTER.test(segment) ||
        decodesToUnsafeSegment(segment)
    )
  ) {
    return null;
  }

  const filename = segments[segments.length - 1];
  if (!filename) return null;

  const folders = segments.slice(0, -1);
  return {
    mediaContentId: `${root}/${segments.join("/")}`,
    parentMediaContentId: folders.length
      ? `${root}/${folders.join("/")}`
      : root,
  };
}
