import test from "node:test";
import assert from "node:assert/strict";
import { createMailboxHttpHandler } from "../src/bridge-http.ts";

class MemoryKV {
  values = new Map();
  async get(key, type) {
    const value = this.values.get(key);
    return value === undefined ? null : type === "json" ? JSON.parse(value) : value;
  }
  async put(key, value) { this.values.set(key, value); }
  async list({ prefix, limit = 100 }) {
    const keys = [...this.values.keys()]
      .filter((key) => key.startsWith(prefix))
      .sort()
      .slice(0, limit)
      .map((name) => ({ name }));
    return { keys, list_complete: true };
  }
}

test("HTTP API creates and reads a mailbox task", async () => {
  const handler = createMailboxHttpHandler(new MemoryKV());
  const createdResponse = await handler.fetch(new Request("https://example.test/mcp/app/threads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Bitte unabhängig prüfen." }),
  }));
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.match(created.id, /^[0-9a-f-]{36}$/);
  assert.equal(created.status, "waiting_for_claude");

  const readResponse = await handler.fetch(new Request(
    "https://example.test/mcp/app/threads/" + created.id,
  ));
  assert.equal(readResponse.status, 200);
  const thread = await readResponse.json();
  assert.equal(thread.events[0].body, "Bitte unabhängig prüfen.");
});

test("HTTP API rejects malformed, oversized, and unsupported requests", async () => {
  const handler = createMailboxHttpHandler(new MemoryKV());
  const wrongType = await handler.fetch(new Request("https://example.test/mcp/app/threads", {
    method: "POST",
    body: "message",
  }));
  assert.equal(wrongType.status, 415);

  const invalidJson = await handler.fetch(new Request("https://example.test/mcp/app/threads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  }));
  assert.equal(invalidJson.status, 400);

  const tooLarge = await handler.fetch(new Request("https://example.test/mcp/app/threads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "x".repeat(21_001) }),
  }));
  assert.equal(tooLarge.status, 413);

  const wrongMethod = await handler.fetch(new Request("https://example.test/mcp/app/threads", {
    method: "DELETE",
  }));
  assert.equal(wrongMethod.status, 405);
});

test("HTTP API never exposes unrelated paths or malformed IDs", async () => {
  const handler = createMailboxHttpHandler(new MemoryKV());
  const unrelated = await handler.fetch(new Request("https://example.test/mcp/app/other"));
  assert.equal(unrelated.status, 404);

  const malformedId = await handler.fetch(new Request(
    "https://example.test/mcp/app/threads/not-a-uuid",
  ));
  assert.equal(malformedId.status, 404);
});

test("HTTP API lists recent task history with a bounded limit", async () => {
  const handler = createMailboxHttpHandler(new MemoryKV());
  for (const message of ["Erster Auftrag", "Zweiter Auftrag"]) {
    await handler.fetch(new Request("https://example.test/mcp/app/threads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }));
  }
  const response = await handler.fetch(new Request(
    "https://example.test/mcp/app/threads?limit=1",
  ));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.count, 1);
  assert.ok(["Erster Auftrag", "Zweiter Auftrag"].includes(payload.threads[0].events[0].body));
  const invalidLimit = await handler.fetch(new Request(
    "https://example.test/mcp/app/threads?limit=101",
  ));
  assert.equal(invalidLimit.status, 400);
});
