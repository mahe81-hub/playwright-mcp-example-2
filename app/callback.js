const CALLBACK_KEYS = ["result", "doppelblick_result", "doppelblick_question", "doppelblick_conversation", "doppelblick_cancelled", "doppelblick_failed", "errorMessage"];

export function buildShortcutLaunchUrl({ pageUrl, conversationId, question, transcript }) {
  if (typeof pageUrl !== "string" || typeof conversationId !== "string" || !conversationId || typeof question !== "string" || !question.trim() || question.length > 8000 || typeof transcript !== "string" || !transcript.trim() || transcript.length > 24000) throw new TypeError("Invalid Doppelblick shortcut input");
  const page = new URL(pageUrl);
  const localHttpPage = page.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(page.hostname);
  if (page.protocol !== "https:" && !localHttpPage) throw new TypeError("Doppelblick callback requires HTTPS or local HTTP development");
  const callback = new URL(page.origin + page.pathname);
  callback.searchParams.set("doppelblick_conversation", conversationId);
  callback.searchParams.set("doppelblick_question", question.trim());
  const cancelled = new URL(callback); cancelled.searchParams.set("doppelblick_cancelled", "1");
  const failed = new URL(callback); failed.searchParams.set("doppelblick_failed", "1");
  const params = new URLSearchParams({ name: "Doppelblick", input: "text", text: JSON.stringify({ question: question.trim(), context: transcript }), "x-success": callback.toString(), "x-cancel": cancelled.toString(), "x-error": failed.toString() });
  return "shortcuts://x-callback-url/run-shortcut?" + params.toString();
}

export function readShortcutCallback(search) {
  const params = new URLSearchParams(search);
  const result = params.get("result") ?? params.get("doppelblick_result");
  const error = params.get("errorMessage");
  const cancelled = params.has("doppelblick_cancelled");
  const failed = params.has("doppelblick_failed");
  const conversationId = params.get("doppelblick_conversation");
  const question = params.get("doppelblick_question");
  return { hasCallback: Boolean(result !== null || error || cancelled || failed || conversationId), result, error, cancelled, failed, conversationId, question };
}

export function shouldCreateInitialConversation(activeId, storageLoadError, search) {
  return !activeId && !storageLoadError && !readShortcutCallback(search).hasCallback;
}

export function clearShortcutCallback(params) {
  for (const key of CALLBACK_KEYS) params.delete(key);
  return params;
}
