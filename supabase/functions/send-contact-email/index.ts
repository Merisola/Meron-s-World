import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { withSupabase } from "npm:@supabase/server@1";

import { parseContactInput, saveAndSend } from "../_shared/contact.ts";
import {
  hashIp,
  ipSalt,
  json,
  readTextLimited,
  sanitizeHeader,
  sha256Hex,
  withCors,
} from "../_shared/http.ts";
import { consumeRateLimit } from "../_shared/rate-limit.ts";

const MAX_BODY_BYTES = 16 * 1024;
const MIN_FORM_AGE_MS = 2500;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

const handler = withSupabase(
  { auth: "publishable", cors: "disabled" },
  async (req, ctx) => {
    if (req.method !== "POST") {
      return json({ ok: false, error: "method_not_allowed" }, 405);
    }

    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: "body_too_large" }, 413);
    }

    const raw = await readTextLimited(req, MAX_BODY_BYTES);
    if (raw === null) {
      return json({ ok: false, error: "body_too_large" }, 413);
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ ok: false, error: "invalid_body" }, 400);
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    // Honeypot: a real visitor never sees this field. Bots get the same
    // response as a successful submission, but nothing is saved.
    if (String(payload.website ?? "").trim()) {
      return json({ ok: true });
    }

    const startedAt = Number(payload.t);
    const age = Date.now() - startedAt;
    if (
      !Number.isFinite(startedAt) ||
      age < MIN_FORM_AGE_MS ||
      age > MAX_FORM_AGE_MS
    ) {
      return json({ ok: false, error: "too_fast" }, 400);
    }

    const ipHash = await hashIp(req);
    const userAgent = sanitizeHeader(req.headers.get("user-agent"), 300);
    const parsed = parseContactInput(payload, ipHash, userAgent);
    if (!parsed.ok) {
      return json({ ok: false, error: parsed.error }, 400);
    }

    const emailKey = await sha256Hex(
      `${parsed.value.email}:${ipSalt()}`,
    );
    const admin = ctx.supabaseAdmin;

    const [ipAllowed, emailAllowed, emailHourAllowed] = await Promise.all([
      consumeRateLimit(admin, `contact:ip:${ipHash}`, 10 * 60, 5),
      consumeRateLimit(admin, `contact:email:${emailKey}`, 60, 1),
      consumeRateLimit(admin, `contact:email-hour:${emailKey}`, 60 * 60, 5),
    ]);

    if (!ipAllowed || !emailAllowed || !emailHourAllowed) {
      return json({ ok: false, error: "rate_limited" }, 429);
    }

    const result = await saveAndSend(admin, parsed.value);

    // The visitor sees success even when Resend fails: the message is already
    // saved, and list_contact_messages surfaces the failure to the owner.
    return json({ ok: true, id: result.id });
  },
);

Deno.serve(withCors(handler));
