const STORAGE_KEY = "doppelblick-local-v1";
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES_PER_CONVERSATION = 200;
const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024;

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
      ? "Speicherkonflikt: Ein anderer Tab hat Daten geändert. Bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden); es wird nichts überschrieben."
      : "Speicherfehler: Vorhandene lokale Daten werden nicht überschrieben. Bitte zuerst die Rohdaten sichern oder prüfen.";
    return false;
  }

  let previousRaw = null;
  let writeAttempted = false;
  try {
    previousRaw = localStorage.getItem(STORAGE_KEY);
    if (previousRaw !== storageSnapshot) {
      storageConflict = true;
      copyStatus.textContent = "Speicherkonflikt erkannt. Deine Änderung wurde nicht gespeichert; bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden) und prüfe dann die Daten.";
      return false;
    }
    const nextRaw = JSON.stringify(conversations);
    const validation = window.DoppelblickCore.parseStored(nextRaw);
    if (!validation.ok) {
      copyStatus.textContent = "Speichern blockiert: Die Daten bestehen die strenge Integritätsprüfung nicht.";
      return false;
    }

    // A successful setItem call is not treated as proof that the exact bytes
    // are now stored. Read back and compare before updating the snapshot.
    writeAttempted = true;
    localStorage.setItem(STORAGE_KEY, nextRaw);
    const verifiedRaw = localStorage.getItem(STORAGE_KEY);
    if (verifiedRaw !== nextRaw) {
      const restored = window.DoppelblickCore.restoreStorageValue(localStorage, STORAGE_KEY, previousRaw);
      storageConflict = true;
      storageLoadError = !restored;
      copyStatus.textContent = restored
        ? "Speichern nicht verifiziert: Der vorherige Speicherstand wurde wiederhergestellt. Bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden)."
        : "KRITISCH: Speichern und Wiederherstellung des vorherigen Speicherstands konnten nicht bestätigt werden. Bitte keine weiteren Änderungen vornehmen und vorhandene Sicherungen bewahren.";
      return false;
    }
    storageSnapshot = verifiedRaw;
    return true;
  } catch {
    if (writeAttempted) {
      const restored = window.DoppelblickCore.restoreStorageValue(localStorage, STORAGE_KEY, previousRaw);
      storageConflict = true;
      storageLoadError = !restored;
      copyStatus.textContent = restored
        ? "Speichern fehlgeschlagen. Der vorherige Speicherstand wurde wiederhergestellt; bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden)."
        : "KRITISCH: Speichern fehlgeschlagen und der vorherige Speicherstand konnte nicht bestätigt wiederhergestellt werden. Bitte keine weiteren Änderungen vornehmen und vorhandene Sicherungen bewahren.";
    } else {
      copyStatus.textContent = "Speichern fehlgeschlagen. Die Änderung wurde zurückgenommen; bitte lokalen Speicher prüfen.";
    }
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
  if (!conversation) {
    copyStatus.textContent = "Es ist kein aktives Gespräch ausgewählt. Bitte zuerst ein Gespräch anlegen.";
    return false;
  }
  if (!text.trim()) return false;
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
    conversation.title = Array.from(text.trim().replace(/\s+/g, " ")).slice(0, 42).join("") || "Neues Gespräch";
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
  return window.DoppelblickCore.buildHandoffText(provider, activeConversation());
}

async function copyFor(provider) {
  const conversation = activeConversation();
  if (!conversation) {
    copyStatus.textContent = "Bitte zuerst ein Gespräch auswählen.";
    return;
  }
  const { messages, privateNoteCount } = window.DoppelblickCore.handoffMessages(conversation.messages);
  if (messages.length === 0) {
    copyStatus.textContent = privateNoteCount
      ? "Es gibt nur private Notizen. Sie wurden nicht übergeben; füge zuerst eine normale Nachricht hinzu."
      : "Bitte schreibe zuerst eine Nachricht.";
    return;
  }
  const text = buildHandoffText(provider);
  try {
    await navigator.clipboard.writeText(text);
    copyStatus.textContent = "Text für " + provider + " kopiert. " +
      (privateNoteCount ? privateNoteCount + " private Notiz(en) wurden bewusst ausgeschlossen. " : "") +
      "Öffne " + provider + " und füge ihn dort ein.";
  } catch {
    copyStatus.textContent = "Kopieren wurde vom Browser blockiert. Bitte markiere den Chattext und kopiere ihn manuell.";
  }
}

async function shareFor(provider) {
  const conversation = activeConversation();
  if (!conversation) {
    copyStatus.textContent = "Bitte zuerst ein Gespräch auswählen.";
    return;
  }
  const { messages, privateNoteCount } = window.DoppelblickCore.handoffMessages(conversation.messages);
  if (messages.length === 0) {
    copyStatus.textContent = privateNoteCount
      ? "Es gibt nur private Notizen. Sie werden nicht geteilt; füge zuerst eine normale Nachricht hinzu."
      : "Bitte schreibe zuerst eine Nachricht.";
    return;
  }
  const text = buildHandoffText(provider);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: "Doppelblick – Gesprächsübergabe an " + provider,
        text
      });
      copyStatus.textContent = "Teilen-Vorgang beendet. Bitte prüfe in " + provider + ", ob der Text angekommen ist und sende ihn dort bei Bedarf selbst. Doppelblick kann nicht erkennen, ob die Ziel-App die Nachricht tatsächlich übernommen oder gesendet hat. " +
        (privateNoteCount ? privateNoteCount + " private Notiz(en) wurden ausgeschlossen." : "Private Notizen wurden ausgeschlossen.");
      return;
    } catch (error) {
      if (error && error.name === "AbortError") {
        copyStatus.textContent = "Teilen abgebrochen. Es wurde nichts an einen Dienst gesendet.";
        return;
      }
      // Unsupported share target or browser error: fall back to clipboard below.
    }
  }
  await copyFor(provider);
}

window.addEventListener("storage", (event) => {
  if (event.storageArea !== localStorage) return;
  if (event.key === STORAGE_KEY || event.key === null) {
    storageConflict = true;
    copyStatus.textContent = "Ein anderer Tab hat den lokalen Speicher geändert. Bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden), bevor du weiterarbeitest.";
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
  if (!activeConversation()) {
    copyStatus.textContent = "Es gibt kein aktives Gespräch. Bitte zuerst ein Gespräch anlegen.";
    return;
  }
  const provider = replyProvider.value;
  if (addMessage(provider === "Notiz" ? "note" : "assistant", provider, text)) {
    replyInput.value = "";
  }
});
document.querySelector("#delete-chat").addEventListener("click", () => {
  const conversation = activeConversation();
  if (!conversation) return;
  if (!window.confirm("Dieses Gespräch aus der App-Liste entfernen? Die App kann eine sichere physische Löschung aus Browser-Speicher oder Sicherungskopien nicht garantieren.")) return;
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
document.querySelector("#share-chatgpt").addEventListener("click", () => shareFor("ChatGPT"));
document.querySelector("#copy-claude").addEventListener("click", () => copyFor("Claude"));
document.querySelector("#share-claude").addEventListener("click", () => shareFor("Claude"));

document.querySelector("#export-data").addEventListener("click", () => {
  let raw = null;
  let readFailed = false;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    readFailed = true;
  }
  const payload = window.DoppelblickCore.exportPayload(raw, conversations);
  if (!payload.ok) {
    copyStatus.textContent = readFailed
      ? "Der Speicher ist nicht lesbar und es gibt keine Gesprächsdaten im Arbeitsspeicher. Es wurde keine leere Sicherung erzeugt."
      : "Es sind keine gespeicherten oder im Arbeitsspeicher vorhandenen Gespräche vorhanden. Es wurde keine leere Sicherung erzeugt.";
    return;
  }
  if (!window.confirm("Die Sicherungsdatei kann den vollständigen Gesprächsverlauf einschließlich privater Notizen im Klartext enthalten. Sie ist nicht verschlüsselt. Nur fortfahren, wenn du sie sicher speichern kannst.")) {
    copyStatus.textContent = "Export abgebrochen. Die lokalen Originaldaten wurden nicht verändert.";
    return;
  }

  try {
    const blob = new Blob([payload.raw], { type: payload.format === "json" ? "application/json;charset=utf-8" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "doppelblick-sicherung-" + new Date().toISOString().slice(0, 10) + "." + payload.format;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    copyStatus.textContent = "Der Browser konnte den Export nicht starten. Die lokalen Originaldaten wurden nicht verändert.";
    return;
  }

  const noteCount = conversations.reduce((sum, item) => sum + item.messages.filter((message) => message.role === "note").length, 0);
  const sourceNotice = payload.source === "memory"
    ? " ACHTUNG: Export aus dem Arbeitsspeicher, nicht aus localStorage; nach einem Neuladen können diese Daten verloren sein."
    : "";
  const privacyNotice = noteCount
    ? " Die Sicherung enthält " + noteCount + " private Notiz(en) im Klartext. Nicht an KI-Dienste senden."
    : "";
  const contentNotice = payload.valid
    ? "Der Download wurde angestoßen."
    : "Der unveränderte Export beschädigter Rohdaten als Textdatei wurde angestoßen.";
  copyStatus.textContent = contentNotice + " Bitte kontrolliere, ob die Datei tatsächlich gespeichert wurde." + sourceNotice + privacyNotice;
});

const importInput = document.querySelector("#import-data");
document.querySelector("#import-data-button").addEventListener("click", () => importInput.click());
importInput.addEventListener("change", async () => {
  const file = importInput.files?.[0];
  if (!file) return;
  try {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      copyStatus.textContent = "Wiederherstellung abgebrochen: Die Datei ist größer als das Sicherheitslimit von 20 MiB.";
      return;
    }
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    const parsed = window.DoppelblickCore.parseStored(raw);
    if (!parsed.ok) {
      copyStatus.textContent = "Wiederherstellung abgebrochen: Die Datei enthält keine gültige Doppelblick-Sicherung.";
      return;
    }
    let currentRaw;
    try {
      currentRaw = localStorage.getItem(STORAGE_KEY);
    } catch {
      copyStatus.textContent = "Wiederherstellung fehlgeschlagen: Der aktuelle lokale Speicher kann nicht gelesen werden.";
      return;
    }
    if (window.DoppelblickCore.importConflict(currentRaw, storageSnapshot, storageConflict)) {
      storageConflict = true;
      copyStatus.textContent = "Wiederherstellung blockiert: Der aktuelle Speicher hat sich geändert. Bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden), bevor du Daten ersetzt.";
      return;
    }
    const count = parsed.value.length;
    const confirmation = window.DoppelblickCore.importConfirmation({
      storageLoadError, storageSnapshot, conversations, importCount: count
    });
    if (!window.confirm(confirmation)) {
      copyStatus.textContent = "Wiederherstellung abgebrochen. Die vorhandenen Daten bleiben unverändert.";
      return;
    }

    // Re-read after the confirmation dialog: this closes the avoidable user-delay race window.
    let immediatelyBeforeWrite;
    try {
      immediatelyBeforeWrite = localStorage.getItem(STORAGE_KEY);
    } catch {
      copyStatus.textContent = "Wiederherstellung abgebrochen: Der Speicher ist unmittelbar vor dem Schreiben nicht lesbar.";
      return;
    }
    if (window.DoppelblickCore.importConflict(immediatelyBeforeWrite, storageSnapshot, storageConflict)) {
      storageConflict = true;
      copyStatus.textContent = "Wiederherstellung blockiert: Der Speicher wurde während der Bestätigung verändert. Es wurde nichts überschrieben.";
      return;
    }

    const previousRaw = immediatelyBeforeWrite;
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      const readBack = localStorage.getItem(STORAGE_KEY);
      if (readBack !== raw) {
        const restored = window.DoppelblickCore.restoreStorageValue(localStorage, STORAGE_KEY, previousRaw);
        storageConflict = true;
        storageLoadError = !restored;
        copyStatus.textContent = restored
          ? "Wiederherstellung fehlgeschlagen: Der Rücklesetest stimmte nicht. Der vorherige Speicherstand wurde wiederhergestellt; bitte schließe die App vollständig und öffne sie erneut (im Browser alternativ den Tab neu laden)."
          : "KRITISCH: Rücklesetest fehlgeschlagen und der vorherige Speicherstand konnte nicht bestätigt wiederhergestellt werden. Bitte keine weiteren Änderungen vornehmen und vorhandene Sicherungen bewahren.";
        return;
      }
    } catch {
      const restored = window.DoppelblickCore.restoreStorageValue(localStorage, STORAGE_KEY, previousRaw);
      storageConflict = true;
      storageLoadError = !restored;
      copyStatus.textContent = restored
        ? "Wiederherstellung fehlgeschlagen. Der vorherige Speicherstand wurde wiederhergestellt."
        : "KRITISCH: Speichern und Wiederherstellung des vorherigen Speicherstands konnten nicht bestätigt werden. Bitte keine weiteren Änderungen vornehmen.";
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
  copyStatus.textContent = "Speicherfehler: Die vorhandenen lokalen Daten konnten nicht gelesen werden und werden nicht überschrieben. Bitte zuerst „Daten sichern“ wählen, um den unveränderten Rohinhalt zu exportieren.";
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      copyStatus.textContent = "Offline-Speicherung konnte nicht aktiviert werden.";
    });
  });
}
