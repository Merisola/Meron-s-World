import type { McpServer } from "npm:@modelcontextprotocol/server@^2.0.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@^4.3.6";
import { parseContactInput, saveAndSend } from "./contact.ts";

function text(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function registerAdminTools(
  server: McpServer,
  admin: SupabaseClient,
): void {
  server.registerTool(
    "send_contact_email",
    {
      title: "Send contact email",
      description:
        "Save a message and send it through Resend. Owner-only. If email delivery fails, the row is kept with status='failed'.",
      inputSchema: z.object({
        name: z.string().min(1).max(120),
        email: z.string().email().max(254),
        subject: z.string().max(200).optional(),
        message: z.string().min(1).max(5000),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ name, email, subject, message }) => {
      const parsed = parseContactInput(
        { name, email, subject, message },
        "owner",
        "mcp-admin",
      );
      if (!parsed.ok) throw new Error(parsed.error);

      const result = await saveAndSend(admin, parsed.value);
      return text({
        ok: result.status === "sent",
        id: result.id,
        status: result.status,
        resendId: result.resendId,
        error: result.error,
        note:
          result.status === "failed"
            ? "The message was saved, but Resend delivery failed. Inspect it with list_contact_messages."
            : "Message saved and sent.",
      });
    },
  );

  server.registerTool(
    "list_contact_messages",
    {
      title: "List contact messages",
      description:
        "List saved contact messages, newest first. Owner-only. Includes delivery status and Resend errors.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).default(20),
        status: z.enum(["pending", "sent", "failed"]).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ limit, status }) => {
      let query = admin
        .from("contact_messages")
        .select(
          "id, created_at, name, email, subject, message, status, resend_id, error",
        )
        .order("created_at", { ascending: false })
        .limit(limit);

      if (status) query = query.eq("status", status);

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      return text({
        count: data?.length ?? 0,
        messages: data ?? [],
      });
    },
  );
}
