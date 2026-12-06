import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Edge Functions receive SUPABASE_URL and the secret keys
 * automatically; the secret is never read from the site or committed.
 */
export function adminClient(): SupabaseClient {
  if (cached) return cached;

  const url = Deno.env.get("SUPABASE_URL")?.trim();
  let key = "";

  const rawKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawKeys) {
    try {
      const parsed = JSON.parse(rawKeys) as Record<string, string>;
      key = parsed.default ?? Object.values(parsed)[0] ?? "";
    } catch {
      console.error("SUPABASE_SECRET_KEYS is not valid JSON");
    }
  }

  // Legacy projects expose SUPABASE_SERVICE_ROLE_KEY instead.
  key ||= Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? "";

  if (!url || !key) {
    throw new Error("Supabase admin environment is not configured");
  }

  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
