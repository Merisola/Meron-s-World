import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import {
  createMcpHandler,
  McpServer,
} from "npm:@modelcontextprotocol/server@^2.0.0";

import { adminClient } from "../_shared/db.ts";
import { hashIp, json, withCors } from "../_shared/http.ts";
import { consumeRateLimit } from "../_shared/rate-limit.ts";
import {
  registerReadTools,
  SERVER_INSTRUCTIONS,
} from "../_shared/read-tools.ts";

const handler = createMcpHandler(
  () => {
    const server = new McpServer(
      { name: "meron-portfolio", version: "1.0.0" },
      { instructions: SERVER_INSTRUCTIONS, maxToolInputElements: 64 },
    );
    registerReadTools(server);
    return server;
  },
  { maxRequestBodySize: 64 * 1024 },
);

Deno.serve(
  withCors(async (req) => {
    // Public read-only endpoint. The rate limit is best-effort: if the DB is
    // unavailable, reads should still work.
    if (req.method !== "OPTIONS") {
      try {
        const ipHash = await hashIp(req);
        const allowed = await consumeRateLimit(
          adminClient(),
          `mcp:ip:${ipHash}`,
          60,
          120,
        );
        if (!allowed) {
          return json({ ok: false, error: "rate_limited" }, 429);
        }
      } catch (error) {
        console.error(
          "mcp rate limit unavailable:",
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    return handler.fetch(req);
  }),
);
