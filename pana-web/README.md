# PANA — Standalone Web App

An independent PANA OS frontend, kept separate from Épale's production application.

## Deploy as a new Vercel project

1. In Vercel, choose **Add New → Project** and import `eder30205-star/epale`.
2. Select branch `pana/standalone-web-app`.
3. Set **Root Directory** to `pana-web`.
4. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
5. Add these environment variables using the PANA staging project only:
   - `VITE_SUPABASE_URL` — the staging project's URL.
   - `VITE_SUPABASE_PUBLISHABLE_KEY` — the staging project's publishable key (never a service-role or secret key).
6. Deploy first as a Vercel preview. Do not attach Épale's production Supabase project.

## Local development

```bash
npm install
npm run dev
```

## Implemented in this first web shell

- Independent responsive PANA interface
- Email/password Supabase authentication
- English and Spanish UI toggle
- PANA chat via the authenticated `pana` Edge Function
- Conversation history from `pana_conversations` and `pana_messages`
- Entry points to Épale, Chambea and Flechao (future integrations remain clearly marked)

Voice, file uploads, external web research, billing, reminders and autonomous background jobs are not presented as live until their services are implemented and tested.
