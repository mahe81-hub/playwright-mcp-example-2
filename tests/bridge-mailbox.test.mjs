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

  listCalls = 0;
  async list({ prefix, limit = 100 }) {
    this.listCalls += 1;
    const all = [...this.values.keys()].filter((key) => key.startsWith(prefix)).sort();
    return {
      keys: all.slice(0, limit).map((name) => ({ name })),
      list_complete: all.length <= limit,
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

test("bounds Claude task listing to one page and at most 100 KV reads", async () => {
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
  assert.ok(tasks.length <= 50);
  assert.equal(store.listCalls, 1);
  assert.equal(await listClaudeTasks(store, 100).then((items) => items.length), 100);
  await assert.rejects(() => listClaudeTasks(store, 101), /limit/);
  assert.equal(store.listCalls, 2);
});

test("does not follow additional KV pages beyond the bounded first page", async () => {
  let listCalls = 0;
  const store = {
    async get() { return null; },
    async put() {},
    async list() {
      listCalls += 1;
      return { keys: [], list_complete: false, cursor: "next-page" };
    },
  };
  assert.deepEqual(await listClaudeTasks(store), []);
  assert.equal(listCalls, 1);
});
