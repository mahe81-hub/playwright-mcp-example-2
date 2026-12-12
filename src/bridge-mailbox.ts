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
  list(options: {
    prefix: string;
    limit?: number;
    cursor?: string;
  }): Promise<{
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
  }>;
}

const PREFIX = "doppelblick:thread:";
const THREAD_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_BODY_CHARS = 20_000;
const MAX_EVENTS = 40;
const MAX_LIST_PAGES = 1_000;

function cleanBody(value: unknown): string {
  if (typeof value !== "string") throw new Error("Nachricht muss Text sein.");
  const body = value.trim();
  if (!body) throw new Error("Nachricht darf nicht leer sein.");
  if (body.length > MAX_BODY_CHARS) throw new Error("Nachricht ist zu lang (max. 20.000 Zeichen).");
  return body;
}

function threadKey(id: string): string {
  // IDs are generated with crypto.randomUUID(); reject malformed IDs before
  // constructing a storage key so callers cannot address arbitrary KV keys.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("Ungültige Thread-ID.");
  }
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
  const body = cleanBody(message);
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
      body,
      createdAt: now,
    }],
  };
  await save(store, thread);
  return thread;
}

/**
 * List every open Claude task across KV pages. KV list ordering is not a
 * correctness guarantee; the returned tasks are sorted by creation time.
 */
export async function listClaudeTasks(store: MailboxStore): Promise<DoppelblickThread[]> {
  const tasks: DoppelblickThread[] = [];
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const listed = await store.list({
      prefix: PREFIX,
      limit: 1_000,
      ...(cursor ? { cursor } : {}),
    });

    const threads = await Promise.all(listed.keys.map(({ name }) =>
      store.get<DoppelblickThread>(name, "json")
    ));
    for (const thread of threads) {
      if (thread?.status === "waiting_for_claude") tasks.push(thread);
    }

    if (listed.list_complete) {
      return tasks.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    if (!listed.cursor || seenCursors.has(listed.cursor)) {
      throw new Error("KV-Liste konnte nicht vollständig gelesen werden (ungültiger Cursor).");
    }
    seenCursors.add(listed.cursor);
    cursor = listed.cursor;
  }

  throw new Error("KV-Liste überschreitet das sichere Seitenlimit.");
}

/** List recent threads for the authenticated iPhone app history view. */
export async function listThreads(
  store: MailboxStore,
  limit = 50,
): Promise<DoppelblickThread[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("Ungültiges Verlaufslimit (1 bis 100).");
  }

  const threads: DoppelblickThread[] = [];
  let cursor: string | undefined;
  const seenCursors = new Set<string>();

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const listed = await store.list({
      prefix: PREFIX,
      limit: 1_000,
      ...(cursor ? { cursor } : {}),
    });
    const pageThreads = await Promise.all(listed.keys.map(({ name }) =>
      store.get<DoppelblickThread>(name, "json")
    ));
    for (const thread of pageThreads) {
      if (thread) threads.push(thread);
    }

    if (listed.list_complete) {
      return threads
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, limit);
    }
    if (!listed.cursor || seenCursors.has(listed.cursor)) {
      throw new Error("KV-Verlauf konnte nicht vollständig gelesen werden (ungültiger Cursor).");
    }
    seenCursors.add(listed.cursor);
    cursor = listed.cursor;
  }

  throw new Error("KV-Verlauf überschreitet das sichere Seitenlimit.");
}

/** Add Claude's independent analysis or challenge and hand the thread back to ChatGPT. */
export async function submitClaudeReview(
  store: MailboxStore,
  id: string,
  body: unknown,
  kind: "analysis" | "challenge" | "revision" = "analysis",
): Promise<DoppelblickThread> {
  if (!["analysis", "challenge", "revision"].includes(kind)) {
    throw new Error("Ungültiger Nachrichtentyp für Claude.");
  }
  const clean = cleanBody(body);
  const key = threadKey(id);
  const thread = await store.get<DoppelblickThread>(key, "json");
  if (!thread) throw new Error("Thread nicht gefunden oder abgelaufen.");
  if (thread.status !== "waiting_for_claude") throw new Error("Thread wartet derzeit nicht auf Claude.");
  if (thread.events.length >= MAX_EVENTS) throw new Error("Maximale Anzahl an Nachrichten erreicht.");
  thread.events.push({
    id: crypto.randomUUID(),
    from: "claude",
    kind,
    body: clean,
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
  const clean = cleanBody(finalAnswer);
  const key = threadKey(id);
  const thread = await store.get<DoppelblickThread>(key, "json");
  if (!thread) throw new Error("Thread nicht gefunden oder abgelaufen.");
  if (thread.status !== "waiting_for_chatgpt") throw new Error("Thread wartet derzeit nicht auf ChatGPT.");
  if (thread.events.length >= MAX_EVENTS) throw new Error("Maximale Anzahl an Nachrichten erreicht.");
  thread.events.push({
    id: crypto.randomUUID(),
    from: "chatgpt",
    kind: "final",
    body: clean,
    createdAt: new Date().toISOString(),
  });
  thread.status = "complete";
  await save(store, thread);
  return thread;
}
