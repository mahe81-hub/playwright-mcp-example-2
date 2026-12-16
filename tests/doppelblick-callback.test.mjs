import test from "node:test";
import assert from "node:assert/strict";
import { buildShortcutLaunchUrl, readShortcutCallback, clearShortcutCallback } from "../app/callback.js";

test("builds an encoded shortcut URL with same-origin success, cancel and error callbacks", () => {
  const transcript = "Du:\nPrüfe 50 % & Rückkehr? äöü";
  const url = new URL(buildShortcutLaunchUrl({ pageUrl: "https://example.github.io/doppelblick/?old=1#chat", conversationId: "conversation-123", transcript }));
  assert.equal(url.protocol, "shortcuts:"); assert.equal(url.hostname, "x-callback-url"); assert.equal(url.pathname, "/run-shortcut");
  assert.equal(url.searchParams.get("name"), "Doppelblick"); assert.equal(url.searchParams.get("input"), "text");
  assert.deepEqual(JSON.parse(url.searchParams.get("text")), { question: transcript });
  const success = new URL(url.searchParams.get("x-success"));
  assert.equal(success.origin, "https://example.github.io"); assert.equal(success.searchParams.get("doppelblick_conversation"), "conversation-123"); assert.equal(success.searchParams.get("doppelblick_question"), transcript);
  assert.equal(new URL(url.searchParams.get("x-cancel")).searchParams.get("doppelblick_cancelled"), "1");
  assert.equal(new URL(url.searchParams.get("x-error")).searchParams.get("doppelblick_failed"), "1");
});

test("rejects insecure non-local origins and incomplete payloads", () => {
  assert.throws(() => buildShortcutLaunchUrl({ pageUrl: "http://example.com/app", conversationId: "c1", transcript: "question" }), /HTTPS/);
  assert.throws(() => buildShortcutLaunchUrl({ pageUrl: "https://example.com/app", conversationId: "", transcript: "question" }), /Invalid/);
});

test("parses success and preserves unrelated query parameters", () => {
  const result = readShortcutCallback("?theme=dark&result=Die+Schlussantwort&doppelblick_conversation=c1&doppelblick_question=Frage");
  assert.equal(result.hasCallback, true); assert.equal(result.result, "Die Schlussantwort"); assert.equal(result.conversationId, "c1"); assert.equal(result.question, "Frage");
  const params = clearShortcutCallback(new URLSearchParams("?theme=dark&result=Antwort&doppelblick_question=Frage")); assert.equal(params.toString(), "theme=dark");
});

test("recognizes cancellation and error callbacks without pretending success", () => {
  const cancelled = readShortcutCallback("?doppelblick_conversation=c1&doppelblick_cancelled=1"); assert.equal(cancelled.cancelled, true); assert.equal(cancelled.result, null);
  const failed = readShortcutCallback("?doppelblick_failed=1&errorMessage=Aktion+fehlgeschlagen"); assert.equal(failed.failed, true); assert.equal(failed.error, "Aktion fehlgeschlagen");
});
