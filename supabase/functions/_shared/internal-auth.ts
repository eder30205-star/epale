// The same random secret is stored in Edge Function secrets and Supabase Vault.
// Public anon/user JWTs alone are insufficient to call privileged workers.
export function isInternal(req: Request): boolean {
  const expected = Deno.env.get("PANA_SCHEDULER_SECRET");
  const provided = req.headers.get("x-pana-scheduler-secret") ?? "";
  if (!expected || expected.length < 32 || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i=0;i<expected.length;i++) diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  return diff === 0;
}
