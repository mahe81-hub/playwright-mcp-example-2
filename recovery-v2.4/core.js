(function (root) {
  "use strict";
  const ALLOWED_ROLES = new Set(["user", "assistant", "note"]);
  const CONVERSATION_KEYS = ["id", "title", "updatedAt", "messages"];
  const MESSAGE_KEYS = ["id", "role", "author", "text", "createdAt"];
  const MAX_HANDOFF_CHARS = 24000;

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

  // JSON.parse silently accepts duplicate object keys and keeps only the last value.
  // Scan first so ambiguous keys are rejected before parsed objects can discard them.
  // Depth counts simultaneously open JSON arrays/objects, including the root.
  const MAX_JSON_DEPTH = 64;
  function hasDuplicateJsonKeys(raw) {
    let index = 0;
    let duplicate = false;
    function whitespace() {
      while (index < raw.length && (raw[index] === " " || raw[index] === "\t"
        || raw[index] === "\n" || raw[index] === "\r")) index++;
    }
    function stringToken() {
      const start = index;
      if (raw[index] !== '"') throw new Error("expected-string");
      index++;
      while (index < raw.length) {
        const char = raw[index++];
        if (char === '"') return JSON.parse(raw.slice(start, index));
        if (char === "\\") {
          if (index >= raw.length) throw new Error("invalid-escape");
          index++;
        } else if (char.charCodeAt(0) < 0x20) {
          throw new Error("invalid-string");
        }
      }
      throw new Error("unterminated-string");
    }
    function value(depth) {
      whitespace();
      const char = raw[index];
      if (char === "{" || char === "[") {
        const nextDepth = depth + 1;
        if (nextDepth > MAX_JSON_DEPTH) throw new Error("too-deep");
        if (char === "{") objectValue(nextDepth);
        else arrayValue(nextDepth);
        return;
      }
      if (char === '"') { stringToken(); return; }
      const start = index;
      while (index < raw.length && raw[index] !== "," && raw[index] !== "]"
        && raw[index] !== "}" && raw[index] !== " " && raw[index] !== "\t"
        && raw[index] !== "\n" && raw[index] !== "\r") index++;
      if (start === index) throw new Error("invalid-value");
      const token = raw.slice(start, index);
      if (!/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.test(token)) {
        throw new Error("invalid-value");
      }
    }
    function objectValue(depth) {
      index++;
      whitespace();
      const keys = new Set();
      if (raw[index] === "}") { index++; return; }
      while (index < raw.length) {
        whitespace();
        const key = stringToken();
        if (keys.has(key)) duplicate = true;
        keys.add(key);
        whitespace();
        if (raw[index++] !== ":") throw new Error("expected-colon");
        value(depth);
        whitespace();
        const separator = raw[index++];
        if (separator === "}") return;
        if (separator !== ",") throw new Error("expected-object-separator");
      }
      throw new Error("unterminated-object");
    }
    function arrayValue(depth) {
      index++;
      whitespace();
      if (raw[index] === "]") { index++; return; }
      while (index < raw.length) {
        value(depth);
        whitespace();
        const separator = raw[index++];
        if (separator === "]") return;
        if (separator !== ",") throw new Error("expected-array-separator");
      }
      throw new Error("unterminated-array");
    }
    try {
      value(0);
      whitespace();
      return index === raw.length && duplicate;
    } catch (error) {
      if (error && error.message === "too-deep") throw error;
      return false;
    }
  }

  function parseStored(raw) {
    if (raw === null) return { ok: true, value: [] };
    if (typeof raw !== "string") return { ok: false, reason: "invalid-raw" };
    try {
      if (hasDuplicateJsonKeys(raw)) return { ok: false, reason: "duplicate-json-key" };
      return validateConversations(JSON.parse(raw));
    } catch {
      return { ok: false, reason: "invalid-json" };
    }
  }
  function handoffMessages(messages) {
    const source = Array.isArray(messages) ? messages : [];
    const visible = source.filter((message) => message && message.role !== "note");
    return { messages: visible, privateNoteCount: source.length - visible.length };
  }
  function buildHandoffText(provider, conversation, maxChars = MAX_HANDOFF_CHARS) {
    if (!conversation || !Array.isArray(conversation.messages)) return "";
    const intro = [
      "Du bist " + provider + " in einem gemeinsamen, kritisch prüfenden Arbeitsablauf.",
      "Analysiere die Aufgabe eigenständig. Stimme nicht nur aus Höflichkeit zu.",
      "Kennzeichne VERIFIED, INFERRED, UNKNOWN und DISPUTED. Nenne konkrete Belege und offene Fragen.",
      "Antworte vollständig und knapp. Behaupte keine Tests oder Live-Prüfungen, die du nicht selbst durchgeführt hast."
    ].join("\n");
    const footer = "Bitte bearbeite die letzte Nutzeraufgabe.";
    const { messages, privateNoteCount } = handoffMessages(conversation.messages);
    const prefix = intro + "\n\nBISHERIGER GESPRÄCHSVERLAUF\n";
    const noteLine = privateNoteCount
      ? "[Hinweis: " + privateNoteCount + " private Notiz(en) wurden bewusst nicht übergeben.]\n\n" : "";
    const suffix = "\n\n" + footer;
    const fixedLength = prefix.length + noteLine.length + suffix.length;
    if (fixedLength >= maxChars) return (prefix + noteLine + suffix).slice(0, maxChars);
    const budget = maxChars - fixedLength;
    const entries = [];
    let used = 0;
    let omitted = 0;
    for (let i = messages.length - 1; i >= 0; i--) {
      const entry = messages[i].author + ":\n" + messages[i].text;
      const separator = entries.length ? "\n\n" : "";
      if (used + separator.length + entry.length <= budget) {
        entries.unshift(entry);
        used += separator.length + entry.length;
      } else {
        omitted = i + 1;
        break;
      }
    }
    let history = entries.join("\n\n");
    if (omitted) {
      const marker = "[Hinweis: " + omitted + " ältere Nachricht(en) wurden wegen des Übergabelimits ausgelassen.]";
      if (marker.length + (history ? 2 : 0) <= budget - history.length) {
        history = marker + (history ? "\n\n" + history : "");
      }
    }
    let result = prefix + noteLine + history + suffix;
    if (result.length > maxChars) result = result.slice(0, maxChars);
    return result;
  }
  function exportPayload(raw, conversations) {
    if (raw !== null) {
      const parsed = parseStored(raw);
      return {
        ok: true, raw, format: parsed.ok ? "json" : "txt",
        source: "storage", valid: parsed.ok
      };
    }
    const checked = validateConversations(conversations);
    if (checked.ok && checked.value.length > 0) {
      return {
        ok: true, raw: JSON.stringify(checked.value), format: "json",
        source: "memory", valid: true
      };
    }
    return { ok: false, reason: "empty-storage-and-memory" };
  }
  function importConflict(currentRaw, snapshot, conflictFlag) {
    return Boolean(conflictFlag) || currentRaw !== snapshot;
  }
  function restoreStorageValue(storage, key, previousRaw) {
    try {
      if (storage.getItem(key) !== previousRaw) {
        if (previousRaw === null) storage.removeItem(key);
        else storage.setItem(key, previousRaw);
      }
      return storage.getItem(key) === previousRaw;
    } catch {
      try {
        return storage.getItem(key) === previousRaw;
      } catch {
        return false;
      }
    }
  }
  function importConfirmation({ storageLoadError, storageSnapshot, conversations, importCount }) {
    if (storageLoadError) {
      const chars = typeof storageSnapshot === "string" ? storageSnapshot.length : 0;
      return "WARNUNG: Der vorhandene lokale Speicher ist beschädigt oder nicht lesbar (" + chars
        + " Rohzeichen). Vor dem Ersetzen zuerst über „Daten sichern“ die unveränderten Rohdaten exportieren. "
        + "Danach werden " + importCount + " Gespräche importiert. Fortfahren?";
    }
    return "Diese Sicherung ersetzt alle derzeit in Doppelblick gespeicherten Gespräche (" + conversations.length
      + "). Importiert werden " + importCount + " Gespräche. Vorher über „Daten sichern“ eine Kopie des aktuellen Standes erstellen. Fortfahren?";
  }
  const api = {
    validateConversations, parseStored, handoffMessages, buildHandoffText,
    exportPayload, importConflict, importConfirmation, restoreStorageValue, MAX_HANDOFF_CHARS
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DoppelblickCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
