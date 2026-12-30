export function isAllowedPushEndpoint(value: unknown): boolean {
  if(typeof value!=="string"||value.length>4096) return false;
  try {
    const u=new URL(value);
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash) return false;
    const h=u.hostname;
    return h==="fcm.googleapis.com"||h==="android.googleapis.com"||
      h==="updates.push.services.mozilla.com"||h==="web.push.apple.com"||
      h.endsWith(".push.apple.com")||h.endsWith(".notify.windows.com");
  } catch { return false; }
}
