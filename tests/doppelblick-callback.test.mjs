import test from "node:test";
import assert from "node:assert/strict";
import { buildShortcutLaunchUrl, readShortcutCallback, clearShortcutCallback, shouldCreateInitialConversation } from "../app/callback.js";

test("builds an encoded shortcut URL with same-origin success, cancel and error callbacks", () => {
  const transcript = "Du:\nPrüfe 50 % & Rückkehr? äöü";
  const url = new URL(buildShortcutLaunchUrl({ pageUrl: "https://example.github.io/doppelblick/?old=1#chat", conversationId: "conversation-123", question: "Was ist die eigentliche Frage?", transcript }));
  assert.equal(url.protocol, "shortcuts:"); assert.equal(url.hostname, "x-callback-url"); assert.equal(url.pathname, "/run-shortcut");
  assert.equal(url.searchParams.get("name"), "Doppelblick"); assert.equal(url.searchParams.get("input"), "text");
  assert.deepEqual(JSON.parse(url.searchParams.get("text")), { question: "Was ist die eigentliche Frage?", context: transcript });
  const success = new URL(url.searchParams.get("x-success"));
  assert.equal(success.origin, "https://example.github.io"); assert.equal(success.searchParams.get("doppelblick_conversation"), "conversation-123"); assert.equal(success.searchParams.get("doppelblick_question"), "Was ist die eigentliche Frage?");
  assert.equal(new URL(url.searchParams.get("x-cancel")).searchParams.get("doppelblick_cancelled"), "1");
  assert.equal(new URL(url.searchParams.get("x-error")).searchParams.get("doppelblick_failed"), "1");
});

test("rejects insecure non-local origins and incomplete payloads", () => {
  assert.throws(() => buildShortcutLaunchUrl({ pageUrl: "http://example.com/app", conversationId: "c1", question: "question", transcript: "context" }), /HTTPS/);
  assert.throws(() => buildShortcutLaunchUrl({ pageUrl: "https://example.com/app", conversationId: "", question: "question", transcript: "context" }), /Invalid/);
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
test("rejects non-HTTP schemes even on loopback hosts", () => {
  const input = { conversationId: "c1", question: "question", transcript: "context" };
  assert.throws(() => buildShortcutLaunchUrl({ ...input, pageUrl: "ftp://localhost/app" }), /HTTPS/);
  assert.throws(() => buildShortcutLaunchUrl({ ...input, pageUrl: "http://example.com/app" }), /HTTPS/);
});

test("allows HTTP only on explicit loopback development hosts", () => {
  const input = { conversationId: "c1", question: "question", transcript: "context" };
  assert.doesNotThrow(() => buildShortcutLaunchUrl({ ...input, pageUrl: "http://localhost:8787/app" }));
  assert.doesNotThrow(() => buildShortcutLaunchUrl({ ...input, pageUrl: "http://127.0.0.1:8787/app" }));
  assert.doesNotThrow(() => buildShortcutLaunchUrl({ ...input, pageUrl: "http://[::1]:8787/app" }));
});

test("does not create a blank conversation before restoring a pending shortcut callback", () => {
  assert.equal(shouldCreateInitialConversation(null, false, "?doppelblick_conversation=c1&result=answer"), false);
  assert.equal(shouldCreateInitialConversation(null, false, "?doppelblick_conversation=c1&doppelblick_cancelled=1"), false);
  assert.equal(shouldCreateInitialConversation(null, false, ""), true);
  assert.equal(shouldCreateInitialConversation("c1", false, ""), false);
  assert.equal(shouldCreateInitialConversation(null, true, ""), false);
});
