// The Supabase project URL and the public contact endpoint.
//
// VITE_SUPABASE_URL is read at build time. Until it is set, the contact form
// falls back to the legacy mailto: draft so the artifact still works. The
// publishable key is safe to ship; the secret key never enters the site.

const envUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
const envKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ??
  "";

const FALLBACK_PUBLISHABLE_KEY =
  "sb_publishable_Evdnme8zNg4U1aluxBc5gA_QQccvZdv";

// Test-build-only override: tests point the form at a mocked endpoint.
const testEndpoint =
  import.meta.env.MODE === "test"
    ? (new URLSearchParams(location.search).get("__backend")?.trim() ?? "")
    : "";

const baseUrl = envUrl.replace(/\/+$/, "");

export const SUPABASE_KEY = envKey || FALLBACK_PUBLISHABLE_KEY;

export const CONTACT_ENDPOINT =
  testEndpoint ||
  (baseUrl ? `${baseUrl}/functions/v1/send-contact-email` : "");

export const CONTACT_BACKEND_READY = Boolean(CONTACT_ENDPOINT && SUPABASE_KEY);
