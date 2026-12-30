import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeSafe, preview, wellFormed } from "../src/lib/safe-uri.js";

test("preview does not split a surrogate-pair emoji at the limit", () => {
  const value = "a".repeat(99) + "😀" + "tail";
  const clipped = preview(value, 100, "...");
  assert.equal(clipped, "a".repeat(99) + "😀...");
  assert.equal(decodeURIComponent(encodeSafe(clipped)), clipped);
});

test("preview preserves complete grapheme clusters", () => {
  assert.equal(preview("ñá🌎", 3), "ñá🌎");
  assert.equal(preview("👩‍👩‍👧‍👦x", 1), "👩‍👩‍👧‍👦…");
});

test("safe encoder repairs unpaired UTF-16 surrogates", () => {
  const malformed = String.fromCharCode(0xD800) + "x" + String.fromCharCode(0xDC00);
  assert.equal(wellFormed(malformed), "�x�");
  assert.doesNotThrow(() => encodeSafe(String.fromCharCode(0xD800)));
});
