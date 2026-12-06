import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const LOCKOUT = process.argv.includes("--lockout");

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^["']|["']$/g, "");
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

loadEnvFile(resolve(ROOT, "supabase/functions/.env"));
loadEnvFile(resolve(ROOT, ".env"));

const base = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");
const publishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_Evdnme8zNg4U1aluxBc5gA_QQccvZdv";
const adminToken = process.env.MCP_ADMIN_TOKEN?.trim() ?? "";

if (!base || !adminToken) {
  console.error("Missing SUPABASE_URL (or VITE_SUPABASE_URL) or MCP_ADMIN_TOKEN.");
  console.error("Run `npm run backend:env`, fill the file, deploy, then retry.");
  process.exit(1);
}

const contactUrl = `${base}/functions/v1/send-contact-email`;
const results = [];

function pass(name) {
  results.push(name);
  console.log(`ok - ${name}`);
}

async function mcpCall(path, payload, headers = {}) {
  const response = await fetch(`${base}/functions/v1/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    const line = text.split(/\r?\n/).find((value) => value.startsWith("data:"));
    if (line) {
      try {
        data = JSON.parse(line.replace(/^data:\s*/, ""));
      } catch {
        // leave data null; the caller reports the status and body
      }
    }
  }
  return { response, data, text };
}

async function contact(payload) {
  const response = await fetch(contactUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: publishableKey,
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  return { response, data };
}

const toolsList = {
  jsonrpc: "2.0",
  id: 2,
  method: "tools/list",
  params: {},
};

try {
  const publicInit = await mcpCall("mcp", {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2026-07-28",
      capabilities: {},
      clientInfo: { name: "meron-backend-test", version: "1.0.0" },
    },
  });
  assert.equal(publicInit.response.status, 200, publicInit.text.slice(0, 300));
  assert.equal(publicInit.data?.result?.serverInfo?.name, "meron-portfolio");
  pass("public MCP initialize");

  const publicTools = await mcpCall("mcp", toolsList);
  assert.equal(publicTools.response.status, 200, publicTools.text.slice(0, 300));
  const publicNames = (publicTools.data?.result?.tools ?? []).map(
    (tool) => tool.name,
  );
  assert.ok(publicNames.includes("get_profile"));
  assert.ok(publicNames.includes("search_portfolio"));
  assert.ok(!publicNames.includes("send_contact_email"));
  pass(`public MCP tools/list (${publicNames.length} tools)`);

  const adminTools = await mcpCall("mcp-admin", toolsList, {
    authorization: `Bearer ${adminToken}`,
  });
  assert.equal(adminTools.response.status, 200, adminTools.text.slice(0, 300));
  const adminNames = (adminTools.data?.result?.tools ?? []).map(
    (tool) => tool.name,
  );
  assert.ok(adminNames.includes("send_contact_email"));
  assert.ok(adminNames.includes("list_contact_messages"));
  pass(`owner MCP tools/list (${adminNames.length} tools)`);

  const badToken = await mcpCall("mcp-admin", toolsList, {
    authorization: "Bearer definitely-not-the-token",
  });
  assert.equal(badToken.response.status, 401);
  pass("owner MCP rejects a bad token");

  const honeypotEmail = `qa+honeypot-${Date.now()}@example.com`;
  const honeypot = await contact({
    name: "QA Honeypot",
    email: honeypotEmail,
    subject: "Honeypot",
    message: "This should never be stored.",
    website: "bot",
    t: Date.now() - 3000,
  });
  assert.equal(honeypot.response.status, 200);
  assert.equal(honeypot.data?.ok, true);
  pass("contact honeypot returns success without saving");

  const tooFast = await contact({
    name: "QA Fast",
    email: `qa+fast-${Date.now()}@example.com`,
    subject: "Too fast",
    message: "Submitted immediately.",
    website: "",
    t: Date.now(),
  });
  assert.equal(tooFast.response.status, 400);
  assert.equal(tooFast.data?.error, "too_fast");
  pass("contact rejects a too-fast submit");

  const oversized = await contact({
    name: "QA Large",
    email: `qa+large-${Date.now()}@example.com`,
    subject: "Large",
    message: "x".repeat(17 * 1024),
    website: "",
    t: Date.now() - 3000,
  });
  assert.equal(oversized.response.status, 413);
  assert.equal(oversized.data?.error, "body_too_large");
  pass("contact rejects an oversized body");

  const email = `qa+limit-${Date.now()}@example.com`;
  const first = await contact({
    name: "QA Limit",
    email,
    subject: "Rate limit first",
    message: "The first message should be accepted.",
    website: "",
    t: Date.now() - 3000,
  });
  assert.equal(first.response.status, 200, JSON.stringify(first.data));
  const second = await contact({
    name: "QA Limit",
    email,
    subject: "Rate limit second",
    message: "The second message should be rate limited.",
    website: "",
    t: Date.now() - 3000,
  });
  assert.equal(second.response.status, 429);
  assert.equal(second.data?.error, "rate_limited");
  pass("contact per-email rate limit");

  const listed = await mcpCall(
    "mcp-admin",
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "list_contact_messages",
        arguments: { limit: 10 },
      },
    },
    { authorization: `Bearer ${adminToken}` },
  );
  assert.equal(listed.response.status, 200, listed.text.slice(0, 300));
  const content = listed.data?.result?.content?.[0]?.text;
  assert.ok(typeof content === "string" && content.includes("messages"));
  pass("owner MCP list_contact_messages");

  if (LOCKOUT) {
    let lastStatus = 0;
    for (let index = 0; index < 10; index += 1) {
      const attempt = await mcpCall("mcp-admin", toolsList, {
        authorization: "Bearer wrong-token",
      });
      lastStatus = attempt.response.status;
    }
    assert.equal(lastStatus, 429);
    pass("owner MCP failed-auth lockout");
  }

  console.log(`\n${results.length} backend checks passed.`);
} catch (error) {
  console.error(`\nBackend check failed: ${error.message}`);
  process.exit(1);
}
