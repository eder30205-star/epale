// URI helpers that tolerate malformed UTF-16 and preserve complete Unicode graphemes.
export function wellFormed(value) {
  const text = String(value ?? "");
  if (typeof text.toWellFormed === "function") return text.toWellFormed();
  return Array.from(text, c => c.length === 1 && /[\\uD800-\\uDFFF]/.test(c) ? "\\uFFFD" : c).join("");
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
