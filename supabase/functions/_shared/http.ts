// Shared HTTP helpers for the portfolio Edge Functions.
//
// No request URL is ever logged: mcp-admin accepts a ?token= fallback for
// clients that cannot set headers, and query strings end up in proxy logs.

const DEV_ORIGINS = [
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  // The single-file artifact is often opened from disk, which sends the
  // serialized opaque origin "null".
  "null",
];

const ALLOW_HEADERS = [
  "authorization",
  "apikey",
  "content-type",
  "accept",
  "mcp-session-id",
  "mcp-protocol-version",
  "last-event-id",
  "x-client-info",
].join(", ");

const ALLOW_METHODS = "GET, POST, DELETE, OPTIONS";

export function allowedOrigins(): string[] {
  const configured = Deno.env.get("SITE_ORIGIN")?.trim();
  if (!configured) return DEV_ORIGINS;
  return configured
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function isOriginAllowed(origin: string | null): boolean {
  // Non-browser clients (curl, MCP servers, CI) send no Origin header. CORS is
  // not the authentication boundary for those clients.
  if (!origin) return true;
  return allowedOrigins().includes(origin);
}

export function corsHeaders(origin: string | null): Headers {
  const headers = new Headers();
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Headers", ALLOW_HEADERS);
  headers.set("Access-Control-Allow-Methods", ALLOW_METHODS);
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

export function json(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

/**
 * Adds the allowlisted CORS headers and converts thrown errors into a 500.
 * Preflight is answered here so the auth middleware never sees it.
 */
export function withCors(
  handler: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    const origin = req.headers.get("origin");

    if (!isOriginAllowed(origin)) {
      return json({ ok: false, error: "origin_not_allowed" }, 403);
    }

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    let response: Response;
    try {
      response = await handler(req);
    } catch (error) {
      // Log the message only. Error objects can contain request details.
      console.error(
        "unhandled request error:",
        error instanceof Error ? error.message : String(error),
      );
      response = json({ ok: false, error: "server_error" }, 500);
    }

    const headers = new Headers(response.headers);
    for (const [key, value] of corsHeaders(origin)) headers.set(key, value);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function ipSalt(): string {
  return Deno.env.get("CONTACT_IP_SALT")?.trim() || "local-dev-only-salt";
}

export async function hashIp(req: Request): Promise<string> {
  return sha256Hex(`${clientIp(req)}:${ipSalt()}`);
}

/**
 * Constant-time-ish comparison. Both values are hashed first, so the compare
 * loop always runs over 64 hex characters and does not leak input length.
 */
export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const [left, right] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

/** Removes CR/LF (email header injection) and collapses whitespace. */
export function sanitizeHeader(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function truncate(value: unknown, max: number): string {
  return String(value ?? "").slice(0, max);
}

/**
 * Reads a request body with a hard byte cap. Returns null when the cap is
 * exceeded, so callers can answer 413 without buffering an unbounded body.
 */
export async function readTextLimited(
  req: Request,
  maxBytes: number,
): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}
