import { test } from "node:test";
import assert from "node:assert/strict";
import { PANA_FUNCTION_NAME } from "../src/lib/pana-function.js";

test("Pana client targets the deployed Supabase Edge Function slug", () => {
  assert.equal(PANA_FUNCTION_NAME, "Pana");
});
