import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { sanitizeHeader, truncate } from "./http.ts";

export type ContactInput = {
  name: string;
  email: string;
  subject: string;
  message: string;
  ipHash: string;
  userAgent: string;
};

export type ContactResult = {
  id: string;
  status: "sent" | "failed";
  resendId: string | null;
  error: string | null;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ParsedContact =
  | { ok: true; value: ContactInput }
  | { ok: false; error: string };

/**
 * Validates and normalizes a contact payload. Header-bound values are stripped
 * of CR/LF, so a name or subject cannot inject extra email headers.
 */
export function parseContactInput(
  payload: Record<string, unknown>,
  ipHash: string,
  userAgent: string,
): ParsedContact {
  const name = sanitizeHeader(payload.name, 120);
  const email = sanitizeHeader(payload.email, 254).toLowerCase();
  const subject =
    sanitizeHeader(payload.subject, 200) || "Portfolio contact message";
  const message = String(payload.message ?? "").trim();

  if (!name) return { ok: false, error: "name_required" };
  if (!email || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: "email_invalid" };
  }
  if (!message) return { ok: false, error: "message_required" };
  if (message.length > 5000) return { ok: false, error: "message_too_long" };

  return {
    ok: true,
    value: { name, email, subject, message, ipHash, userAgent },
  };
}

async function sendViaResend(input: ContactInput): Promise<string> {
  const apiKey = Deno.env.get("RESEND_API_KEY")?.trim();
  const from =
    Deno.env.get("RESEND_FROM")?.trim() || "onboarding@resend.dev";
  const to = Deno.env.get("CONTACT_TO_EMAIL")?.trim();

  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  if (!to) throw new Error("CONTACT_TO_EMAIL is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: input.email,
      subject: input.subject,
      text: [
        `New message from ${input.name} <${input.email}>`,
        "",
        input.message,
        "",
        "---",
        "Sent from the portfolio contact form.",
      ].join("\n"),
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      data && typeof data === "object"
        ? (data as Record<string, unknown>).message ??
          (data as Record<string, unknown>).error
        : null;
    throw new Error(
      `Resend ${response.status}: ${truncate(detail ?? "request failed", 400)}`,
    );
  }

  const id =
    data && typeof data === "object"
      ? (data as Record<string, unknown>).id
      : null;
  if (typeof id !== "string" || !id) {
    throw new Error("Resend did not return an email id");
  }
  return id;
}

/**
 * Saves first, then sends. A Resend failure leaves the row in the table with
 * status='failed' and an error string, while the visitor still sees success:
 * the message is not lost.
 */
export async function saveAndSend(
  admin: SupabaseClient,
  input: ContactInput,
): Promise<ContactResult> {
  const { data, error } = await admin
    .from("contact_messages")
    .insert({
      name: input.name,
      email: input.email,
      subject: input.subject,
      message: input.message,
      ip_hash: input.ipHash,
      user_agent: input.userAgent,
      status: "pending",
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(`could not save message: ${error.message}`);
  }

  const id = String(data.id);
  let status: "sent" | "failed" = "sent";
  let resendId: string | null = null;
  let sendError: string | null = null;

  try {
    resendId = await sendViaResend(input);
  } catch (error) {
    status = "failed";
    sendError = truncate(
      error instanceof Error ? error.message : String(error),
      500,
    );
    // Do not log the message body or the visitor's address.
    console.error("contact email delivery failed:", sendError);
  }

  const { error: updateError } = await admin
    .from("contact_messages")
    .update({ status, resend_id: resendId, error: sendError })
    .eq("id", id);

  if (updateError) {
    console.error("contact status update failed:", updateError.message);
  }

  return { id, status, resendId, error: sendError };
}
