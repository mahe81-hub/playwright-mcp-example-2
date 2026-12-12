import test from "node:test";
import assert from "node:assert/strict";
import {
  createThread,
  listClaudeTasks,
  submitClaudeReview,
  readThread,
  completeThread,
} from "../src/bridge-mailbox.ts";

class MemoryKV {
  values = new Map();

  async get(key, type) {
    const value = this.values.get(key);
    return value === undefined ? null : type === "json" ? JSON.parse(value) : value;
  }

  async put(key, value) {
    this.values.set(key, value);
  }

  async list({ prefix, limit = 1000, cursor }) {
    const all = [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort();
    const offset = cursor ? Number(cursor) : 0;
    const keys = all.slice(offset, offset + limit).map((name) => ({ name }));
    const nextOffset = offset + keys.length;
    const list_complete = nextOffset >= all.length;
    return {
      keys,
      list_complete,
      ...(list_complete ? {} : { cursor: String(nextOffset) }),
    };
  }
}

test("Doppelblick thread moves from user task to Claude review to final answer", async () => {
  const store = new MemoryKV();
  const created = await createThread(store, "Bitte prüfe diese Behauptung unabhängig.");
  assert.equal(created.status, "waiting_for_claude");
  assert.equal(created.events[0].from, "user");

  const pending = await listClaudeTasks(store);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, created.id);

  const reviewed = await submitClaudeReview(store, created.id, "Die Behauptung ist nicht ausreichend belegt.", "challenge");
  assert.equal(reviewed.status, "waiting_for_chatgpt");
  assert.equal(reviewed.events[1].from, "claude");
  assert.equal((await listClaudeTasks(store)).length, 0);

  const completed = await completeThread(store, created.id, "Gegenprüfung abgeschlossen; Beleglage bleibt unklar.");
  assert.equal(completed.status, "complete");
  assert.equal(completed.events[2].from, "chatgpt");
  assert.equal((await readThread(store, created.id)).events.length, 3);
});

test("rejects empty messages and invalid state transitions", async () => {
  const store = new MemoryKV();
  await assert.rejects(() => createThread(store, "   "), /darf nicht leer sein/);
  const created = await createThread(store, "Auftrag");
  await assert.rejects(() => completeThread(store, created.id, "Zu früh"), /wartet derzeit nicht/);
  await submitClaudeReview(store, created.id, "Prüfung");
  await assert.rejects(() => submitClaudeReview(store, created.id, "Doppelte Antwort"), /wartet derzeit nicht/);
});

test("rejects oversized messages, malformed IDs, and invalid Claude event kinds", async () => {
  const store = new MemoryKV();
  await assert.rejects(() => createThread(store, "x".repeat(20_001)), /zu lang/);
  await assert.rejects(() => readThread(store, "../other-key"), /Ungültige Thread-ID/);
  const created = await createThread(store, "Auftrag");
  await assert.rejects(
    () => submitClaudeReview(store, created.id, "Ungültiger Typ", "final"),
    /Ungültiger Nachrichtentyp/,
  );
});

test("lists Claude tasks across multiple KV pages", async () => {
  const store = new MemoryKV();
  for (let index = 0; index < 1_001; index += 1) {
    const id = crypto.randomUUID();
    const createdAt = new Date(index).toISOString();
    store.values.set("doppelblick:thread:" + id, JSON.stringify({
      id,
      status: "waiting_for_claude",
      createdAt,
      updatedAt: createdAt,
      events: [],
    }));
  }

  const tasks = await listClaudeTasks(store);
  assert.equal(tasks.length, 1_001);
  assert.equal(tasks[0].createdAt, new Date(0).toISOString());
  assert.equal(tasks.at(-1).createdAt, new Date(1_000).toISOString());
});

test("rejects a repeated or missing KV pagination cursor instead of silently truncating", async () => {
  const brokenStore = {
    async get() { return null; },
    async put() {},
    async list() { return { keys: [], list_complete: false, cursor: "same" }; },
  };
  await assert.rejects(
    () => listClaudeTasks(brokenStore),
    /ungültiger Cursor/,
  );
});
