(function (root) {
  "use strict";
  const ALLOWED_ROLES = new Set(["user", "assistant", "note"]);
  const CONVERSATION_KEYS = ["id", "title", "updatedAt", "messages"];
  const MESSAGE_KEYS = ["id", "role", "author", "text", "createdAt"];

  function exactKeys(value, expected) {
    return value && typeof value === "object" && !Array.isArray(value)
      && Object.keys(value).length === expected.length
      && expected.every((key) => Object.prototype.hasOwnProperty.call(value, key));
  }
  function validTimestamp(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
  }
  function validateConversations(value) {
    if (!Array.isArray(value) || value.length > 50) return { ok: false, reason: "invalid-list" };
    const ids = new Set();
    for (const conversation of value) {
      if (!exactKeys(conversation, CONVERSATION_KEYS)
        || typeof conversation.id !== "string" || !conversation.id || conversation.id.length > 80
        || ids.has(conversation.id)
        || typeof conversation.title !== "string" || !conversation.title.trim() || conversation.title.length > 80
        || !validTimestamp(conversation.updatedAt)
        || !Array.isArray(conversation.messages) || conversation.messages.length > 200) {
        return { ok: false, reason: "invalid-conversation" };
      }
      ids.add(conversation.id);
      const messageIds = new Set();
      for (const message of conversation.messages) {
        if (!exactKeys(message, MESSAGE_KEYS)
          || typeof message.id !== "string" || !message.id || message.id.length > 80
          || messageIds.has(message.id)
          || !ALLOWED_ROLES.has(message.role)
          || typeof message.author !== "string" || !message.author || message.author.length > 32
          || typeof message.text !== "string" || !message.text.trim() || message.text.length > 12000
          || !validTimestamp(message.createdAt)) {
          return { ok: false, reason: "invalid-message" };
        }
        messageIds.add(message.id);
      }
    }
    return { ok: true, value };
  }
  function parseStored(raw) {
    if (raw === null) return { ok: true, value: [] };
    try {
      const parsed = JSON.parse(raw);
      return validateConversations(parsed);
    } catch {
      return { ok: false, reason: "invalid-json" };
    }
  }
  function handoffMessages(messages) {
    const visible = messages.filter((message) => message.role !== "note");
    return { messages: visible, privateNoteCount: messages.length - visible.length };
  }
  const api = { validateConversations, parseStored, handoffMessages };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DoppelblickCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
