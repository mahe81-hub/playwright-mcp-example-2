import test from "node:test";
import assert from "node:assert/strict";
import { parseConversations } from "../app/storage.js";

test("loads an empty store and preserves a valid conversation", () => {
  assert.deepEqual(parseConversations(null), []);
  const input = [{ id: "c1", title: "Test", updatedAt: 1, messages: [
    { id: "m1", role: "user", author: "Du", text: "Hallo", createdAt: 2 }
  ] }];
  assert.deepEqual(parseConversations(JSON.stringify(input)), input);
});

test("rejects malformed JSON and a non-array root", () => {
  assert.throws(() => parseConversations("{"), SyntaxError);
  assert.throws(() => parseConversations("{}"), TypeError);
});

test("rejects duplicate conversation identifiers instead of silently dropping data", () => {
  const input = [{ id: "same", messages: [] }, { id: "same", messages: [] }];
  assert.throws(() => parseConversations(JSON.stringify(input)), /doppelter Gesprächseintrag/);
});

test("rejects excess conversations and messages rather than truncating them", () => {
  const tooManyConversations = Array.from({ length: 51 }, (_, i) => ({ id: String(i), messages: [] }));
  assert.throws(() => parseConversations(JSON.stringify(tooManyConversations)), /unerwartet viele Gespräche/);
  const tooManyMessages = [{ id: "c1", messages: Array.from({ length: 201 }, () => ({ role: "user", text: "x" })) }];
  assert.throws(() => parseConversations(JSON.stringify(tooManyMessages)), /Gesprächseintrag/);
});

test("rejects invalid roles and overlong message content", () => {
  assert.throws(() => parseConversations(JSON.stringify([{ id: "c1", messages: [
    { role: "system", text: "nicht erlaubt" }
  ] }])), /Nachrichteneintrag/);
  assert.throws(() => parseConversations(JSON.stringify([{ id: "c1", messages: [
    { role: "user", text: "x".repeat(12001) }
  ] }])), /Nachrichteneintrag/);
});

test("does not mutate the supplied data", () => {
  const input = [{ id: "c1", title: "Test", messages: [{ role: "user", text: "Hallo" }] }];
  const before = JSON.stringify(input);
  parseConversations(JSON.stringify(input));
  assert.equal(JSON.stringify(input), before);
});
