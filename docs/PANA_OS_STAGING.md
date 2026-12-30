# PANA OS — Phase 1 / initial Phase 2
This branch is **not a production deployment**. Existing Épale, PANA and Flechao
features remain in source. No need to upload a ZIP or overwrite App.jsx manually.

## Implemented
- Grapheme-safe URI sharing, strict fragment parsing, validated legacy token handling,
  post-level error isolation; standard Supabase OAuth and recovery paths retained.
- Real persisted report submission; administrator review; shared persistent feed/chat
  blocking using the existing bloqueos table. Public page/profile/AI visibility is not
  yet fully unified across the ecosystem.
- PANA OS private reminders in chat (explicit confirmation) and a direct task panel,
  transactional notification generation every minute. No arbitrary code execution.
- Daily aggregate feedback/tool-failure evaluation and admin review. Proposals are
  deterministic, not autonomous prompt or code deployment; personal data isn't copied.
- Privileged scheduler and push worker secrets, task/feedback ownership checks,
  tool allowlist, atomic per-user chat/voice quota, known push endpoint validation,
  five-attempt delivery workflow with per-subscription success tracking.
- Unit tests, build and GitHub CI (subject to workflow permission).
- No changes to the old src/src/App.jsx, public SEO routes, existing feed categories,
  authentication methods, PANA tool names or automated publication types.

## Staging prerequisites / order (not performed)
1. Create a separate Supabase staging project or sanitized test clone. Confirm the
   actual schema and RLS (including base PANA tables, which are missing from this
   repository), existing SQL scripts, functions and cron job ownership. Do not copy
   real user data into staging. Existing scripts must be installed before these migrations.
   Verify notification post_id supports NULL (existing PANA SQL uses NULL), and
   pana_tool_logs has created_at, ok, etc.; validate pending action type constraints.
2. Configure staging-only secrets in Vault and Edge Function settings. For
   202612300002, set Vault names pana_scheduler_secret, pana_gateway_key,
   pana_project_url. Set Edge PANA_SCHEDULER_SECRET to the same random >=32-character
   value. The gateway key is the staging anon JWT; the URL must be the staging
   Supabase project origin. Never commit secrets; do not use production project data.
3. Apply migrations 001 through 004 to staging after inspection. Worker authentication,
   retry changes and quota functions must be available before updated workers/agent
   are deployed. Do not reapply legacy cron scripts after migration 002. They restore
   old unauthenticated commands. Review whether cron is enabled and scheduled jobs
   are owned by the migration role. Configure a separate staging frontend/backend
   project reference before browser tests; legacy source hardcodes production project URLs.
4. Deploy the changed Edge Functions to staging only (pana, pana-voz, pana-autopost,
   epale-push, including the shared modules). Check gateway JWT + service secret;
   never disable JWT verification just to make a call work. Deploy frontend to a
   staging environment after replacing legacy project URLs/keys with staging config.
5. Test signup, Google login, recovery, emoji feed/WhatsApp sharing, public links,
   private messaging, likes/saves/follows, referral, PANA 20+ existing tools, voice,
   alert trigger and all scheduled content types. Verify two-user data isolation,
   admin/report permissions, reminder cancellation, double dispatch, retries,
   push provider compatibility, and quotas. Verify RLS with direct API calls.
   A push accepted by the provider does not guarantee device delivery; rare duplicate
   delivery remains possible after external success but before DB acknowledgement.
   Unknown browser push providers require explicit allowlist review.
6. Review production schema and backup plan separately; approval required before merge,
   secrets changes, deployment or any production migration. Keep initial bot mode draft,
   preserve preexisting job schedules and test restoring the previous functions and cron.
   Never roll back by deleting user-created reports/reminders. Pause cron before
   rolling back app-level code if necessary. Track CI and staging verification in PR.

## Remaining roadmap
Independent Chambea/Flechao source audits and authorized connectors (Flechao partial
adapter retained), full protection across all public/profile/AI views, human moderator
operations, knowledge freshness verification, family/creator permissions, business and
billing providers, multi-model router, complete database migration baseline, external
provider privacy agreements, cross-app account deletion and export, load testing,
full end-to-end/SQL integration tests, branch protection, evaluated code generation/
reviewed deployment. No actual self-modification or payments are implemented.
