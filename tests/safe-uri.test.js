import test from "node:test";
import assert from "node:assert/strict";
import {preview,encodeSafe,parseAuthFragment} from "../src/lib/safe-uri.js";
test("the production feed emoji boundary is safe",()=>{
  const text="a".repeat(119)+"😀"+"tail";
  assert.throws(()=>encodeURIComponent(text.slice(0,120)),URIError);
  const clipped=preview(text,120);
  assert.equal(clipped,"a".repeat(119)+"😀…");
  assert.equal(decodeURIComponent(encodeSafe(clipped)),clipped);
});
test("malformed Unicode and accented Spanish",()=>{
  assert.equal(decodeURIComponent(encodeSafe("ñ\ud800")),"ñ�");
});
test("malformed callback never throws",()=>{
  assert.equal(parseAuthFragment("#access_token=%E0%A4%A"),null);
  assert.equal(parseAuthFragment("#access_token=a%3Db&type=recovery").access_token,"a=b");
});
