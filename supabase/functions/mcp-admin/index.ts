import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import {
  createMcpHandler,
  McpServer,
} from "npm:@modelcontextprotocol/server@^2.0.0";

import { registerAdminTools } from "../_shared/admin-tools.ts";
import { adminClient } from "../_shared/db.ts";
import {
  hashIp,
  json,
  timingSafeEqual,
  withCors,
} from "../_shared/http.ts";
import { consumeRateLimit, peekRateLimit } from "../_shared/rate-limit.ts";
import {
  registerReadTools,
  SERVER_INSTRUCTIONS,
} from "../_shared/read-tools.ts";

const FAIL_WINDOW_SECONDS = 15 * 60;
const FAIL_LIMIT = 10;
const REQUEST_WINDOW_SECONDS = 60;
const REQUEST_LIMIT = 300;

function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * Authorization: Bearer is the primary path. ?token= exists only for MCP
 * clients that cannot set headers. The request URL is never logged.
 */
function presentedToken(req: Request): string {
  const header = bearerToken(req);
  if (header) return header;
  return new URL(req.url).searchParams.get("token")?.trim() ?? "";
}

const handler = createMcpHandler(
  () => {
    const server = new McpServer(
      { name: "meron-portfolio-admin", version: "1.0.0" },
      {
        instructions:
          `${SERVER_INSTRUCTIONS} This endpoint also exposes owner-only contact tools.`,
        maxToolInputElements: 64,
      },
    );
    registerReadTools(server);
    registerAdminTools(server, adminClient());
    return server;
  },
  { maxRequestBodySize: 64 * 1024 },
);

Deno.serve(
  withCors(async (req) => {
    const expected = Deno.env.get("MCP_ADMIN_TOKEN")?.trim() ?? "";
    if (expected.length < 32) {
      return json({ ok: false, error: "server_misconfigured" }, 500);
    }

    const admin = adminClient();
    const ipHash = await hashIp(req);
    const failBucket = `mcp-admin:fail:${ipHash}`;

    // Lockout is checked before the token compare, so a brute-force loop gets
    // 429s without doing more comparisons.
    const failures = await peekRateLimit(
      admin,
      failBucket,
      FAIL_WINDOW_SECONDS,
    );
    if (failures >= FAIL_LIMIT) {
      return json({ ok: false, error: "locked_out" }, 429);
    }

    const allowed = await consumeRateLimit(
      admin,
      `mcp-admin:req:${ipHash}`,
      REQUEST_WINDOW_SECONDS,
      REQUEST_LIMIT,
    );
    if (!allowed) {
      return json({ ok: false, error: "rate_limited" }, 429);
    }

    const valid = await timingSafeEqual(presentedToken(req), expected);
    if (!valid) {
      await consumeRateLimit(
        admin,
        failBucket,
        FAIL_WINDOW_SECONDS,
        FAIL_LIMIT,
      );
      return json(
        { ok: false, error: "unauthorized" },
        401,
        { "WWW-Authenticate": 'Bearer realm="mcp-admin"' },
      );
    }

    return handler.fetch(req);
  }),
);
