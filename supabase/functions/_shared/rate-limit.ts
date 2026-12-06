import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

/**
 * Increments a fixed-window counter and returns whether the caller is still
 * inside the limit. Throws on DB errors so callers can decide fail-open vs
 * fail-closed.
 */
export async function consumeRateLimit(
  admin: SupabaseClient,
  bucket: string,
  windowSeconds: number,
  limit: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  });
  if (error) throw new Error(`rate limit failed: ${error.message}`);
  return data === true;
}

/** Reads the current window counter without incrementing it. */
export async function peekRateLimit(
  admin: SupabaseClient,
  bucket: string,
  windowSeconds: number,
): Promise<number> {
  const { data, error } = await admin.rpc("rate_limit_peek", {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`rate limit peek failed: ${error.message}`);
  return typeof data === "number" ? data : 0;
}
