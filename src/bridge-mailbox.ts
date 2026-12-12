/**
 * Doppelblick mailbox core.
 *
 * Storage-only primitives for a two-agent review thread. This module deliberately
 * contains no model/API calls, credentials, email delivery, or deployment logic.
 * A later authenticated HTTP/MCP adapter can expose these operations.
 */
export type Agent = "chatgpt" | "claude" | "user";
export type ThreadStatus = "waiting_for_claude" | "waiting_for_chatgpt" | "complete";

export interface ThreadEvent {
  id: string;
  from: Agent;
  kind: "task" | "analysis" | "challenge" | "revision" | "final";
  body: string;
  createdAt: string;
}

export interface DoppelblickThread {
  id: string;
  status: ThreadStatus;
  createdAt: string;
  updatedAt: string;
  events: ThreadEvent[];
}

export interface MailboxStore {
  get<T = unknown>(key: string, type: "json"): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  list(options: { prefix: string; limit?: number }): Promise<{ keys: Array<{ name: string }> }>;
}

const PREFIX = "doppelblick:thread:";
const THREAD_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_BODY_CHARS = 20_000;
const MAX_EVENTS = 40;

function cleanBody(value: unknown): string {
  if (typeof value !== "string") throw new Error("Nachricht muss Text sein.");
  const body = value.trim();
  if (!body) throw new Error("Nachricht darf nicht leer sein.");
  if (body.length > MAX_BODY_CHARS) throw new Error("Nachricht ist zu lang (max. 20.000 Zeichen).");
  return body;
}

function threadKey(id: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Ungültige Thread-ID.");
  return PREFIX + id;
}

async function save(store: MailboxStore, thread: DoppelblickThread): Promise<void> {
  thread.updatedAt = new Date().toISOString();
  await store.put(threadKey(thread.id), JSON.stringify(thread), {
    expirationTtl: THREAD_TTL_SECONDS,
  });
}

/** Create a review request that Claude can later pick up through an authenticated adapter. */
export async function createThread(
  store: MailboxStore,
  message: unknown,
): Promise<DoppelblickThread> {
  const now = new Date().toISOString();
  const thread: DoppelblickThread = {
    id: crypto.randomUUID(),
    status: "waiting_for_claude",
    createdAt: now,
    updatedAt: now,
    events: [{
      id: crypto.randomUUID(),
      from: "user",
      kind: "task",
      body: cleanBody(message),
      createdAt: now,
    }],
  };
  await save(store, thread);
  return thread;
}

/** List open Claude tasks. KV list order is not treated as a correctness guarantee. */
export async function listClaudeTasks(store: MailboxStore): Promise<DoppelblickThread[]> {
  const listed = await store.list({ prefix: PREFIX, limit: 100 });
  const threads = await Promise.all(listed.keys.map(async ({ name }) =>
    store.get<DoppelblickThread>(name, "json")
  ));
  return threads
    .filter((thread): thread is DoppelblickThread =>
      !!thread && thread.status === "waiting_for_claude"
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Add Claude's independent analysis or challenge and hand the thread back to ChatGPT. */
export async function submitClaudeReview(
  store: MailboxStore,
  id: string,
  body: unknown,
  kind: "analysis" | "challenge" | "revision" = "analysis",
): Promise<DoppelblickThread> {
  const key = threadKey(id);
  const thread = await store.get<DoppelblickThread>(key, "json");
  if (!thread) throw new Error("Thread nicht gefunden oder abgelaufen.");
  if (thread.status !== "waiting_for_claude") throw new Error("Thread wartet derzeit nicht auf Claude.");
  if (thread.events.length >= MAX_EVENTS) throw new Error("Maximale Anzahl an Nachrichten erreicht.");
  thread.events.push({
    id: crypto.randomUUID(),
    from: "claude",
    kind,
    body: cleanBody(body),
    createdAt: new Date().toISOString(),
  });
  thread.status = "waiting_for_chatgpt";
  await save(store, thread);
  return thread;
}

/** Read a complete thread for the final joint review. */
export async function readThread(
  store: MailboxStore,
  id: string,
): Promise<DoppelblickThread | null> {
  return store.get<DoppelblickThread>(threadKey(id), "json");
}

/** Mark the thread complete after ChatGPT has checked Claude's response. */
export async function completeThread(
  store: MailboxStore,
  id: string,
  finalAnswer: unknown,
): Promise<DoppelblickThread> {
  const key = threadKey(id);
  const thread = await store.get<DoppelblickThread>(key, "json");
  if (!thread) throw new Error("Thread nicht gefunden oder abgelaufen.");
  if (thread.status !== "waiting_for_chatgpt") throw new Error("Thread wartet derzeit nicht auf ChatGPT.");
  if (thread.events.length >= MAX_EVENTS) throw new Error("Maximale Anzahl an Nachrichten erreicht.");
  thread.events.push({
    id: crypto.randomUUID(),
    from: "chatgpt",
    kind: "final",
    body: cleanBody(finalAnswer),
    createdAt: new Date().toISOString(),
  });
  thread.status = "complete";
  await save(store, thread);
  return thread;
}
