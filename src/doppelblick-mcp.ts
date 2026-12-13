import { env } from "cloudflare:workers";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { createMailboxHttpHandler } from "./bridge-http";
import {
  listClaudeTasks,
  readThread,
  submitClaudeReview,
} from "./bridge-mailbox";

function textResult(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

/**
 * Claude-facing tools for the existing authenticated Worker.
 *
 * The OAuthProvider in index.ts protects this handler. It deliberately does
 * not invoke a model, send email, or call any paid service.
 */
function createDoppelblickServer() {
  const server = new McpServer({
    name: "Doppelblick Bridge",
    version: "0.1.0",
  });

  server.registerTool(
    "doppelblick_list_tasks",
    {
      description:
        "List up to the requested number of open Doppelblick tasks from one bounded KV page. The page may not include every pending task because KV key order is not chronological. Does not change any task.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).default(50),
      }),
    },
    async ({ limit }) => textResult(await listClaudeTasks(env.OAUTH_KV, limit)),
  );

  server.registerTool(
    "doppelblick_read_thread",
    {
      description:
        "Read the complete history of one Doppelblick task by its exact UUID. Use this before writing a review.",
      inputSchema: {
        id: z.string().uuid().describe("Exact Doppelblick task UUID"),
      },
    },
    async ({ id }) => {
      const thread = await readThread(env.OAUTH_KV, id);
      if (!thread) return textResult({ error: "Task not found or expired." });
      return textResult(thread);
    },
  );

  server.registerTool(
    "doppelblick_submit_review",
    {
      description:
        "Submit Claude's independent analysis, challenge, or revision for a task that is waiting for Claude. This hands the task back to ChatGPT. Do not claim agreement unless the evidence supports it.",
      inputSchema: {
        id: z.string().uuid().describe("Exact Doppelblick task UUID"),
        body: z.string().min(1).max(20_000).describe("Claude's review text"),
        kind: z.enum(["analysis", "challenge", "revision"]).default("analysis"),
      },
    },
    async ({ id, body, kind }) => {
      try {
        const updated = await submitClaudeReview(env.OAUTH_KV, id, body, kind);
        return textResult({
          id: updated.id,
          status: updated.status,
          eventCount: updated.events.length,
          message: "Claude review stored. The task is now waiting for ChatGPT.",
        });
      } catch (error) {
        return {
          isError: true,
          content: [{
            type: "text" as const,
            text: error instanceof Error ? error.message : "Review could not be stored.",
          }],
        };
      }
    },
  );

  return server;
}

const claudeMcpHandler = createMcpHandler(createDoppelblickServer);
const mailboxHttpHandler = createMailboxHttpHandler(env.OAUTH_KV);

/**
 * Both the Claude MCP endpoint and the iPhone app API are dispatched only
 * after OAuthProvider has validated the bearer token for the /mcp resource.
 */
export const doppelblickMcpHandler = {
  fetch(request: Request, bindings: unknown, _ctx: ExecutionContext) {
    const pathname = new URL(request.url).pathname;
    if (pathname === "/mcp/app" || pathname.startsWith("/mcp/app/")) {
      return mailboxHttpHandler.fetch(request);
    }
    return claudeMcpHandler.fetch(request, bindings);
  },
};
