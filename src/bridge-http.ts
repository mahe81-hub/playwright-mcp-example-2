import {
  createThread,
  readThread,
  listThreads,
  type MailboxStore,
} from "./bridge-mailbox.ts";

const MAX_REQUEST_CHARS = 21_000;

function json(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Small same-origin HTTP surface for the iPhone app.
 * The caller must mount this handler only behind the existing OAuthProvider.
 */
export function createMailboxHttpHandler(store: MailboxStore) {
  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const collectionPath = "/mcp/app/threads";
      if (url.pathname !== collectionPath && !url.pathname.startsWith(collectionPath + "/")) {
        return json({ error: "Not found." }, 404);
      }

      if (url.pathname === collectionPath && request.method === "GET") {
        const requestedLimit = Number(url.searchParams.get("limit") ?? "50");
        try {
          const threads = await listThreads(store, requestedLimit);
          return json({ threads, count: threads.length });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Could not list tasks." }, 400);
        }
      }

      if (url.pathname === collectionPath && request.method === "POST") {
        const contentLength = Number(request.headers.get("Content-Length") ?? "0");
        if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_CHARS) {
          return json({ error: "Request body is too large." }, 413);
        }
        if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
          return json({ error: "Content-Type must be application/json." }, 415);
        }

        let payload: unknown;
        try {
          const raw = await request.text();
          if (raw.length > MAX_REQUEST_CHARS) return json({ error: "Request body is too large." }, 413);
          payload = JSON.parse(raw);
        } catch {
          return json({ error: "Invalid JSON body." }, 400);
        }

        if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
            !("message" in payload)) {
          return json({ error: "A message field is required." }, 400);
        }

        try {
          const thread = await createThread(store, (payload as { message: unknown }).message);
          return json({
            id: thread.id,
            status: thread.status,
            createdAt: thread.createdAt,
          }, 201);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Could not create task." }, 400);
        }
      }

      const match = url.pathname.match(/^\/mcp\/app\/threads\/([0-9a-f-]{36})$/i);
      if (match && request.method === "GET") {
        try {
          const thread = await readThread(store, match[1]);
          return thread ? json(thread) : json({ error: "Task not found or expired." }, 404);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Could not read task." }, 400);
        }
      }

      if (request.method !== "GET" && request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }
      return json({ error: "Not found." }, 404);
    },
  };
}
