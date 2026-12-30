import {test} from "node:test";
import assert from "node:assert/strict";
import {isAllowedPushEndpoint} from "../supabase/functions/_shared/push-endpoint.ts";
test("known providers allowed",()=>{
  for(const url of ["https://fcm.googleapis.com/fcm/send/abc","https://updates.push.services.mozilla.com/wpush/v2/x","https://web.push.apple.com/Qabc","https://wns2.notify.windows.com/x"])assert.equal(isAllowedPushEndpoint(url),true);
});
test("reject unauthorized destinations and credentials",()=>{
  for(const url of ["http://fcm.googleapis.com/a","https://127.0.0.1/x","https://fcm.googleapis.com.attacker.test","https://a@fcm.googleapis.com/x","https://fcm.googleapis.com:444/x","https://example.com","https://fcm.googleapis.com/x#frag"]) assert.equal(isAllowedPushEndpoint(url),false,url);
});
