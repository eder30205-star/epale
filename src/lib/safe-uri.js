// Treat malformed UTF-16 as replacement characters, never as URL errors.
export function wellFormed(value) {
  const text = String(value ?? "");
  if (typeof text.toWellFormed === "function") return text.toWellFormed();
  return Array.from(text, c => c.length === 1 && /[\uD800-\uDFFF]/.test(c) ? "\uFFFD" : c).join("");
}
export function encodeSafe(value) {
  return encodeURIComponent(wellFormed(value));
}
export function preview(value, limit, suffix = "…") {
  const text = wellFormed(value);
  const parts = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), x => x.segment)
    : Array.from(text);
  return parts.length > limit ? parts.slice(0, limit).join("") + suffix : text;
}
// Strict parsing: do not repair malformed credentials or trust inherited properties.
export function parseAuthFragment(hash) {
  const result = Object.create(null);
  try {
    for (const pair of String(hash ?? "").replace(/^#/, "").split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      const key = decodeURIComponent(eq < 0 ? pair : pair.slice(0, eq));
      const value = decodeURIComponent(eq < 0 ? "" : pair.slice(eq + 1));
      if (Object.hasOwn(result, key)) return null;
      result[key] = value;
    }
    return result;
  } catch { return null; }
}
