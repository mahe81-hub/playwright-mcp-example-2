const STORAGE_KEY = "doppelblick-local-v1";
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES_PER_CONVERSATION = 200;
const MAX_HANDOFF_CHARS = 24000;
const ALLOWED_ROLES = new Set(["user", "assistant", "note"]);

const listEl = document.querySelector("#conversation-list");
const titleEl = document.querySelector("#conversation-title");
const messagesEl = document.querySelector("#messages");
const messageInput = document.querySelector("#message-input");
const replyInput = document.querySelector("#reply-input");
const replyProvider = document.querySelector("#reply-provider");
const copyStatus = document.querySelector("#copy-status");

let storageLoadError = false;
let storageConflict = false;
let storageSnapshot = null;
let conversations = loadConversations();
let activeId = conversations[0]?.id ?? null;

function safeString(value, maxLength) {
  return typeof value === "string" ? value.slice(0, maxLength) : "";
}

function safeTimestamp(value) {
  return Number.isFinite(value) && Math.abs(value) <= 8.64e15 ? value : Date.now();
}

function loadConversations() {
  try {
    storageSnapshot = localStorage.getItem(STORAGE_KEY);
    const parsed = window.DoppelblickCore.parseStored(storageSnapshot);
    if (!parsed.ok) throw new Error(parsed.reason);
    return parsed.value;
  } catch {
    storageLoadError = true;
    return [];
  }
}

function persist() {
  if (storageLoadError || storageConflict) {
    copyStatus.textContent = storageConflict
      ? "Speicherkonflikt: Ein anderer Tab hat Daten geändert. Bitte diesen Tab neu laden; es wird nichts überschrieben."
      : "Speicherfehler: Vorhandene lokale Daten werden nicht überschrieben. Bitte keine neuen Gespräche anlegen und Safari-Website-Daten nicht löschen, bis der Speicherinhalt gesichert oder geprüft wurde.";
    return false;
  }
  try {
    const currentRaw = localStorage.getItem(STORAGE_KEY);
    if (currentRaw !== storageSnapshot) {
      storageConflict = true;
      copyStatus.textContent = "Speicherkonflikt erkannt. Deine Änderung wurde nicht gespeichert; bitte neu laden und die Daten prüfen.";
      return false;
    }
    const nextRaw = JSON.stringify(conversations);
    const validation = window.DoppelblickCore.parseStored(nextRaw);
    if (!validation.ok) {
      copyStatus.textContent = "Speichern blockiert: Die Daten bestehen die strenge Integritätsprüfung nicht.";
      return false;
    }
    localStorage.setItem(STORAGE_KEY, nextRaw);
    storageSnapshot = nextRaw;
    return true;
  } catch {
    copyStatus.textContent = "Speichern fehlgeschlagen. Die Änderung wurde zurückgenommen; bitte lokalen Speicher prüfen.";
    return false;
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2);
}

function createConversation() {
  if (storageLoadError) {
    copyStatus.textContent = "Neues Gespräch nicht möglich: Der vorhandene lokale Speicher konnte nicht sicher gelesen werden und wird deshalb nicht überschrieben.";
    return;
  }
  if (conversations.length >= MAX_CONVERSATIONS) {
    copyStatus.textContent = "Das Limit von 50 Gesprächen ist erreicht. Es wird nichts automatisch gelöscht. Bitte sichere Daten und entferne ein Gespräch manuell.";
    return;
  }
  const previousConversations = [...conversations];
  const previousActiveId = activeId;
  const item = { id: makeId(), title: "Neues Gespräch", updatedAt: Date.now(), messages: [] };
  conversations.unshift(item);
  conversations = conversations.slice(0, MAX_CONVERSATIONS);
  activeId = item.id;
  if (!persist()) {
    conversations = previousConversations;
    activeId = previousActiveId && conversations.some((conversation) => conversation.id === previousActiveId)
      ? previousActiveId
      : conversations[0]?.id ?? null;
    render();
    return;
  }
  render();
  messageInput.focus();
}

function activeConversation() {
  return conversations.find((item) => item.id === activeId) ?? null;
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(timestamp));
}

function addMessage(role, author, text) {
  const conversation = activeConversation();
  if (!conversation || !text.trim()) return false;
  if (conversation.messages.length >= MAX_MESSAGES_PER_CONVERSATION) {
    copyStatus.textContent = "Dieses Gespräch hat das lokale Nachrichtenlimit erreicht. Bitte starte ein neues.";
    return false;
  }
  const previous = {
    messageCount: conversation.messages.length,
    title: conversation.title,
    updatedAt: conversation.updatedAt
  };
  conversation.messages.push({ id: makeId(), role, author, text: text.trim(), createdAt: Date.now() });
  if (conversation.messages.length === 1 && role === "user") {
    conversation.title = text.trim().replace(/\s+/g, " ").slice(0, 42) || "Neues Gespräch";
  }
  conversation.updatedAt = Date.now();
  conversations.sort((a, b) => b.updatedAt - a.updatedAt);
  if (!persist()) {
    conversation.messages.length = previous.messageCount;
    conversation.title = previous.title;
    conversation.updatedAt = previous.updatedAt;
    conversations.sort((a, b) => b.updatedAt - a.updatedAt);
    render();
    return false;
  }
  render();
  return true;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render() {
  listEl.replaceChildren();
  for (const conversation of conversations) {
    const button = element("button", "conversation-item" + (conversation.id === activeId ? " active" : ""));
    button.type = "button";
    button.append(element("strong", "", conversation.title || "Neues Gespräch"));
    button.append(element("span", "", conversation.messages.length + " Nachrichten"));
    button.addEventListener("click", () => { activeId = conversation.id; render(); });
    listEl.append(button);
  }

  const conversation = activeConversation();
  titleEl.textContent = conversation?.title || "Neues Gespräch";
  messagesEl.replaceChildren();
  if (!conversation || conversation.messages.length === 0) {
    const empty = element("div", "empty-state");
    empty.append(element("div", "spark", "✦"));
    empty.append(element("h3", "", "Ein Gedanke. Zwei Blickwinkel."));
    empty.append(element("p", "", "Schreibe deine Aufgabe. Danach kannst du den Text bewusst an ChatGPT oder Claude übergeben und die Antwort hier speichern."));
    messagesEl.append(empty);
  } else {
    for (const message of conversation.messages) {
      const bubble = element("article", "message " + message.role);
      bubble.append(element("span", "meta", message.author + " · " + formatDate(message.createdAt)));
      bubble.append(element("div", "message-body", message.text));
      messagesEl.append(bubble);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}

function buildHandoffText(provider) {
  const conversation = activeConversation();
  if (!conversation) return "";
  const intro = [
    "Du bist " + provider + " in einem gemeinsamen, kritisch prüfenden Arbeitsablauf.",
    "Analysiere die Aufgabe eigenständig. Stimme nicht nur aus Höflichkeit zu.",
    "Kennzeichne VERIFIED, INFERRED, UNKNOWN und DISPUTED. Nenne konkrete Belege und offene Fragen.",
    "Antworte vollständig und knapp. Behaupte keine Tests oder Live-Prüfungen, die du nicht selbst durchgeführt hast."
  ].join("\n");
  const footer = "Bitte bearbeite die letzte Nutzeraufgabe.";
  const historyBudget = Math.max(1000, MAX_HANDOFF_CHARS - intro.length - footer.length - 180);
  const selected = [];
  let remaining = historyBudget;
  let omitted = 0;

  for (let index = conversation.messages.length - 1; index >= 0; index -= 1) {
    const message = conversation.messages[index];
    if (message.role === "note") continue;
    const entry = message.author + ":\n" + message.text;
    const separatorLength = selected.length ? 2 : 0;
    if (entry.length + separatorLength <= remaining) {
      selected.unshift(entry);
      remaining -= entry.length + separatorLength;
      continue;
    }
    omitted = conversation.messages.slice(0, index + 1).filter((item) => item.role !== "note").length;
    if (selected.length === 0 && remaining > 0) {
      const authorPrefix = message.author + ":\n";
      const textBudget = Math.max(0, remaining - authorPrefix.length);
      selected.unshift(authorPrefix.slice(0, remaining) + message.text.slice(-textBudget));
    }
    break;
  }

  const privateNoteCount = conversation.messages.filter((message) => message.role === "note").length;
  const history = [
    privateNoteCount ? "[Hinweis: " + privateNoteCount + " private Notiz(en) wurden bewusst nicht übergeben.]" : "",
    omitted ? "[Hinweis: " + omitted + " ältere Nachricht(en) oder Nachrichtenteile wurden wegen des Übergabelimits ausgelassen.]" : "",
    ...selected
  ].filter(Boolean).join("\n\n");
  return [
    intro,
    "",
    "BISHERIGER GESPRÄCHSVERLAUF (maximal " + MAX_HANDOFF_CHARS.toLocaleString("de-DE") + " Zeichen)",
    history,
    "",
    footer
  ].join("\n");
}

async function copyFor(provider) {
  const text = buildHandoffText(provider);
  if (!text) {
    copyStatus.textContent = "Bitte schreibe zuerst eine Nachricht.";
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    copyStatus.textContent = "Text für " + provider + " kopiert. Öffne " + provider + " und füge ihn dort ein.";
  } catch {
    copyStatus.textContent = "Kopieren wurde vom Browser blockiert. Bitte markiere den Chattext und kopiere ihn manuell.";
  }
}

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    storageConflict = true;
    copyStatus.textContent = "Ein anderer Tab hat den lokalen Speicher geändert. Bitte lade diesen Tab neu, bevor du weiterarbeitest.";
  }
});

document.querySelector("#new-chat").addEventListener("click", createConversation);
document.querySelector("#message-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;
  if (!activeConversation()) createConversation();
  if (addMessage("user", "Du", text)) {
    messageInput.value = "";
    messageInput.focus();
  }
});
document.querySelector("#reply-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = replyInput.value.trim();
  if (!text) return;
  const provider = replyProvider.value;
  if (addMessage(provider === "Notiz" ? "note" : "assistant", provider, text)) {
    replyInput.value = "";
  }
});
document.querySelector("#delete-chat").addEventListener("click", () => {
  const conversation = activeConversation();
  if (!conversation) return;
  if (!window.confirm("Dieses Gespräch aus der App-Liste entfernen? Die App aktualisiert ihren lokalen Speicher. Eine sichere physische Löschung aus Browser-Speicher oder Sicherungskopien kann sie nicht garantieren.")) return;
  const previousConversations = conversations;
  const previousActiveId = activeId;
  conversations = conversations.filter((item) => item.id !== activeId);
  activeId = conversations[0]?.id ?? null;
  if (!persist()) {
    conversations = previousConversations;
    activeId = previousActiveId;
    render();
    return;
  }
  render();
});
document.querySelector("#copy-chatgpt").addEventListener("click", () => copyFor("ChatGPT"));
document.querySelector("#copy-claude").addEventListener("click", () => copyFor("Claude"));
document.querySelector("#export-data").addEventListener("click", () => {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    copyStatus.textContent = "Der lokale Speicher konnte nicht gelesen werden; Export nicht möglich.";
    return;
  }
  if (raw === null) raw = "[]";
  const parsed = window.DoppelblickCore.parseStored(raw);
  const extension = parsed.ok ? "json" : "txt";
  const blob = new Blob([raw], { type: parsed.ok ? "application/json;charset=utf-8" : "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "doppelblick-sicherung-" + new Date().toISOString().slice(0, 10) + "." + extension;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  copyStatus.textContent = parsed.ok
    ? "Rohdaten-Sicherung wurde erstellt."
    : "Beschädigte Rohdaten wurden unverändert als Textdatei exportiert.";
});


const importInput = document.querySelector("#import-data");
document.querySelector("#import-data-button").addEventListener("click", () => importInput.click());
importInput.addEventListener("change", async () => {
  const file = importInput.files?.[0];
  if (!file) return;
  try {
    const raw = await file.text();
    const parsed = window.DoppelblickCore.parseStored(raw);
    if (!parsed.ok) {
      copyStatus.textContent = "Wiederherstellung abgebrochen: Die Datei enthält keine gültige Doppelblick-Sicherung.";
      return;
    }
    if (storageConflict) {
      copyStatus.textContent = "Wiederherstellung blockiert: Ein anderer Tab hat den Speicher geändert. Bitte diesen Tab neu laden und erneut prüfen.";
      return;
    }
    let currentRaw;
    try {
      currentRaw = localStorage.getItem(STORAGE_KEY);
    } catch {
      copyStatus.textContent = "Wiederherstellung fehlgeschlagen: Der aktuelle lokale Speicher kann nicht gelesen werden.";
      return;
    }
    if (currentRaw !== storageSnapshot) {
      storageConflict = true;
      copyStatus.textContent = "Wiederherstellung blockiert: Der aktuelle Speicher hat sich geändert. Bitte neu laden, bevor du Daten ersetzt.";
      return;
    }
    const count = parsed.value.length;
    if (!window.confirm("Diese Sicherung ersetzt alle derzeit in Doppelblick gespeicherten Gespräche (" + conversations.length + "). Importiert werden " + count + " Gespräche. Vorher über „Daten sichern“ eine Kopie des aktuellen Standes erstellen. Fortfahren?")) {
      copyStatus.textContent = "Wiederherstellung abgebrochen. Die vorhandenen Daten bleiben unverändert.";
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      if (localStorage.getItem(STORAGE_KEY) !== raw) {
        storageConflict = true;
        copyStatus.textContent = "Wiederherstellung nicht bestätigt: Der gespeicherte Inhalt stimmt nicht mit der Sicherungsdatei überein. Bitte neu laden und den Speicher prüfen.";
        return;
      }
    } catch {
      copyStatus.textContent = "Wiederherstellung fehlgeschlagen: Der Browser konnte die Sicherung nicht sicher speichern und zurücklesen.";
      return;
    }
    storageSnapshot = raw;
    conversations = parsed.value;
    activeId = conversations[0]?.id ?? null;
    storageLoadError = false;
    storageConflict = false;
    render();
    copyStatus.textContent = "Wiederherstellung abgeschlossen: " + count + " Gespräch(e) geladen.";
  } catch {
    copyStatus.textContent = "Die Sicherungsdatei konnte nicht gelesen werden.";
  } finally {
    importInput.value = "";
  }
});


if (!activeId && !storageLoadError) createConversation();
else render();
if (storageLoadError) {
  copyStatus.textContent = "Speicherfehler: Die vorhandenen lokalen Daten konnten nicht gelesen werden und werden nicht überschrieben. Bitte keine neuen Gespräche anlegen und Safari-Website-Daten nicht löschen, bis der Speicherinhalt gesichert oder geprüft wurde.";
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      copyStatus.textContent = "Offline-Speicherung konnte nicht aktiviert werden.";
    });
  });
}
