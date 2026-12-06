# Supabase backend

Three Edge Functions back the portfolio:

| Function | Auth | Purpose |
| --- | --- | --- |
| `mcp` | none (public, per-IP limit) | Read-only portfolio MCP tools |
| `mcp-admin` | `Authorization: Bearer <MCP_ADMIN_TOKEN>` (or `?token=` fallback) | Read tools plus contact tools |
| `send-contact-email` | publishable key | Contact form: validate, save, send via Resend |

## Setup

1. Log in once: `npx supabase login`
2. Link the project: `npx supabase link --project-ref <ref>`
3. Create the local secrets file without printing values:
   `npm run backend:env`
4. Fill in `supabase/functions/.env`:
   - `RESEND_API_KEY`
   - `RESEND_FROM` (a verified Resend sender, or `onboarding@resend.dev`)
   - `CONTACT_TO_EMAIL`
   - `SITE_ORIGIN` (comma-separated allowlist; include `null` if the
     single-file artifact is opened from disk)
5. Push the migration: `npx supabase db push`
6. Upload secrets: `npx supabase secrets set --env-file supabase/functions/.env`
7. Deploy all functions: `npx supabase functions deploy`
8. Point the site at the project in the root `.env`:
   `VITE_SUPABASE_URL=https://<ref>.supabase.co`
9. Rebuild: `npm run build`
10. Run the deployed checks: `npm run test:backend`

## MCP URLs

- Public: `https://<ref>.supabase.co/functions/v1/mcp`
- Owner: `https://<ref>.supabase.co/functions/v1/mcp-admin`

For clients that can set headers, use
`Authorization: Bearer <MCP_ADMIN_TOKEN>`. The `?token=` form is a fallback
for clients that cannot; query strings can appear in logs, so rotate the token
if it is exposed.

## Token rotation

1. Generate a new token (32+ bytes) and replace `MCP_ADMIN_TOKEN` in
   `supabase/functions/.env`.
2. `npx supabase secrets set --env-file supabase/functions/.env`
3. Update the client configuration. No redeploy is needed.

## Security notes

- `contact_messages` and `rate_limits` are service-role only. RLS is enabled
  with no anon/authenticated policies.
- IPs are stored as salted SHA-256 hashes. Raw IPs are never persisted.
- Failed `mcp-admin` auth attempts are counted per IP hash; 10 failures in
  15 minutes produce a 429 lockout.
- Contact limits: 5 per IP per 10 minutes, 1 per email per minute, 5 per email
  per hour. Body limit: 16 KiB. Message limit: 5000 characters.
- A Resend failure leaves the message saved with `status='failed'`; the
  visitor still sees success. Use `list_contact_messages` to inspect failures.
- `pg_cron` removes rate-limit windows older than a day and contact messages
  older than a year. If `pg_cron` is unavailable, the migration prints a notice
  and skips the schedule.
