import {test} from "node:test";
import assert from "node:assert/strict";
import {encodeSafe,preview,parseAuthFragment,wellFormed} from "../src/lib/safe-uri.js";
test("regression: emoji at original UTF-16 boundary",()=>{
  const text="a".repeat(119)+"😀"+"tail";
  assert.throws(()=>encodeURIComponent(text.slice(0,120)),URIError);
  const clipped=preview(text,120);
  assert.equal(clipped,"a".repeat(119)+"😀…");
  assert.equal(decodeURIComponent(encodeSafe(clipped)),clipped);
});
test("preserves Spanish and grapheme clusters",()=>{
  assert.equal(preview("ñá🌎",3),"ñá🌎");
  assert.equal(preview("👩‍👩‍👧‍👦x",1),"👩‍👩‍👧‍👦…");
  assert.equal(decodeURIComponent(encodeSafe("¡Épale, pana!")), "¡Épale, pana!");
});
test("repairs malformed surrogate pairs",()=>{
  assert.equal(wellFormed("\ud800x\udc00"),"�x�");
  assert.doesNotThrow(()=>encodeSafe("\ud800"));
});
test("strict and safe auth fragment handling",()=>{
  assert.equal(parseAuthFragment("#access_token=a%3Db&type=recovery").access_token,"a=b");
  assert.equal(parseAuthFragment("#access_token=%E0%A4%A"),null);
  assert.equal(parseAuthFragment("#type=recovery&type=signup"),null);
  assert.equal(Object.getPrototypeOf(parseAuthFragment("#__proto__=x")),null);
});
