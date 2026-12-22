import { compareAnswers } from "./compare.js";
import { parseConversations } from "./storage.js";
import { buildShortcutLaunchUrl, readShortcutCallback, clearShortcutCallback, shouldCreateInitialConversation } from "./callback.js";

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
    return parseConversations(localStorage.getItem(STORAGE_KEY)).map((item) => ({
      ...item,
      updatedAt: safeTimestamp(item.updatedAt),
      messages: item.messages.map((message) => ({
        ...message,
        createdAt: safeTimestamp(message.createdAt)
      }))
    }));
  } catch {
    storageLoadError = true;
    return [];
  }
}

function persist() {
  if (storageLoadError) {
    copyStatus.textContent = "Speicherfehler: Vorhandene lokale Daten werden nicht überschrieben. Bitte keine neuen Gespräche anlegen und Safari-Website-Daten nicht löschen, bis der Speicherinhalt gesichert oder geprüft wurde.";
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, MAX_CONVERSATIONS)));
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
    return null;
  }
  if (conversations.length >= MAX_CONVERSATIONS && !window.confirm("Du hast bereits 50 Gespräche. Wenn du fortfährst, wird das älteste Gespräch aus der App-Liste entfernt. Möchtest du fortfahren?")) return null;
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
    return null;
  }
  render();
  messageInput.focus();
  return item;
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
    empty.append(element("p", "", "Schreibe deine Aufgabe und starte Doppelblick. Nach der einmaligen Kurzbefehl-Einrichtung prüfen ChatGPT und Claude die Antworten nacheinander."));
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
  const comparisonOutput = document.querySelector("#comparison-result");
  if (comparisonOutput) comparisonOutput.textContent = "Speichere zuerst je eine Antwort von ChatGPT und Claude. Der Vergleich läuft vollständig lokal.";
}

function buildHandoffText(provider) {
  const conversation = activeConversation();
  if (!conversation) return "";
  const previousAnswer = [...conversation.messages].reverse().find((message) =>
    message.role === "assistant" && message.author !== provider && message.author !== "Unbekannt"
  );
  const intro = [
    "Du bist " + provider + " in Doppelblick. Arbeite unabhängig und kritisch; stimme nicht aus Höflichkeit zu.",
    previousAnswer
      ? "GEGENPRÜFUNG: Prüfe insbesondere die zuletzt gespeicherte Antwort von " + previousAnswer.author + ". Identifiziere konkrete Fehler, unbelegte Behauptungen, ausgelassene Risiken und richtige Punkte. Begründe jede Abweichung."
      : "ERSTPRÜFUNG: Bearbeite die letzte Nutzeraufgabe eigenständig, bevor du dich an einer anderen Modellantwort orientierst.",
    "Kennzeichne wesentliche Aussagen als VERIFIED, INFERRED, UNKNOWN oder DISPUTED. Nenne Belege und offene Fragen.",
    "Wenn du eine frühere Antwort kritisierst, zitiere die konkrete Behauptung und erkläre, was daran stimmt oder nicht stimmt.",
    "Behaupte keine Tests oder Live-Prüfungen, die du nicht selbst durchgeführt hast. Gib am Ende eine verbesserte, vollständige Antwort."
  ].join("\n");
  const footer = previousAnswer
    ? "Bitte liefere jetzt deine unabhängige Gegenprüfung und eine verbesserte Schlussantwort."
    : "Bitte bearbeite jetzt die letzte Nutzeraufgabe eigenständig.";
  const historyBudget = Math.max(1000, MAX_HANDOFF_CHARS - intro.length - footer.length - 180);
  const selected = [];
  let remaining = historyBudget;
  let omitted = 0;

  for (let index = conversation.messages.length - 1; index >= 0; index -= 1) {
    const message = conversation.messages[index];
    const entry = message.author + ":\n" + message.text;
    const separatorLength = selected.length ? 2 : 0;
    if (entry.length + separatorLength <= remaining) {
      selected.unshift(entry);
      remaining -= entry.length + separatorLength;
      continue;
    }
    omitted = index + 1;
    if (selected.length === 0 && remaining > 0) {
      const authorPrefix = message.author + ":\n";
      const textBudget = Math.max(0, remaining - authorPrefix.length);
      selected.unshift(authorPrefix.slice(0, remaining) + message.text.slice(-textBudget));
    }
    break;
  }

  const history = [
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

function startDoppelblick() {
  const conversation = activeConversation();
  if (!conversation || !conversation.messages.some((message) => message.role === "user")) {
    copyStatus.textContent = "Schreibe zuerst deine Frage und füge sie dem Gespräch hinzu.";
    return;
  }
  const transcript = conversation.messages.map((message) => message.author + ":\n" + message.text).join("\n\n").slice(-MAX_HANDOFF_CHARS);
  const question = [...conversation.messages].reverse().find((message) => message.role === "user")?.text ?? "";
  let shortcutUrl;
  try {
    shortcutUrl = buildShortcutLaunchUrl({ pageUrl: location.href, conversationId: conversation.id, question, transcript });
  } catch {
    copyStatus.textContent = "Doppelblick konnte den iPhone-Kurzbefehl nicht vorbereiten. Prüfe die Einrichtungsanleitung und die HTTPS-Adresse.";
    return;
  }
  copyStatus.textContent = "Öffne den iPhone-Kurzbefehl „Doppelblick“ …";
  // Navigation is intentionally initiated directly by the user's tap.
  location.href = shortcutUrl;
}

function receiveDoppelblickResult() {
  const callback = readShortcutCallback(location.search);
  if (!callback.hasCallback) return;
  const matchingConversation = callback.conversationId
    ? conversations.find((item) => item.id === callback.conversationId)
    : null;
  if (matchingConversation) activeId = matchingConversation.id;
  if (callback.error || callback.failed) {
    copyStatus.textContent = "Der iPhone-Kurzbefehl ist fehlgeschlagen: " + (callback.error || "Unbekannter Fehler.");
  } else if (callback.cancelled) {
    copyStatus.textContent = "Der Doppelblick-Durchlauf wurde abgebrochen.";
  } else if (typeof callback.result !== "string" || !callback.result.trim()) {
    copyStatus.textContent = "Der Kurzbefehl ist ohne Schlussantwort zurückgekehrt. Prüfe, ob seine letzte Aktion den Text der zweiten ChatGPT-Antwort zurückgibt.";
  } else {
    if (callback.result.length > 12000) {
      copyStatus.textContent = "Die Schlussantwort ist länger als das sichere lokale Nachrichtenlimit. Sie wurde nicht gekürzt gespeichert; der Rücksprung bleibt zur Wiederherstellung in der Adresszeile erhalten.";
      return;
    }
    if (!matchingConversation) {
      const restoredConversation = createConversation();
      if (!restoredConversation) {
        copyStatus.textContent = "Die ursprüngliche Unterhaltung ist nicht mehr verfügbar und ein neues Gespräch konnte nicht gespeichert werden. Die Schlussantwort bleibt zur Wiederherstellung in der Adresszeile erhalten.";
        return;
      }
      if (callback.question && !addMessage("user", "Du", callback.question)) return;
    }
    if (!addMessage("assistant", "Doppelblick · KI-Gegenprüfung", callback.result)) return;
    copyStatus.textContent = "Doppelblick ist abgeschlossen. Die Schlussantwort wurde diesem Gespräch hinzugefügt.";
  }
  const params = new URLSearchParams(location.search);
  clearShortcutCallback(params);
  const remaining = params.toString();
  history.replaceState({}, "", location.pathname + (remaining ? "?" + remaining : "") + location.hash);
}

async function handoffTo(provider) {
  const text = buildHandoffText(provider);
  if (!text) {
    copyStatus.textContent = "Bitte schreibe zuerst eine Nachricht.";
    return;
  }

  // Open synchronously inside the tap handler so iOS Safari can treat it as a user-initiated navigation.
  const destination = provider === "ChatGPT" ? "https://chatgpt.com/" : "https://claude.ai/";
  const openedWindow = window.open(destination, "_blank");
  if (openedWindow) openedWindow.opener = null;
  const opened = Boolean(openedWindow);

  try {
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
    await navigator.clipboard.writeText(text);
    copyStatus.textContent = opened
      ? "Auftrag kopiert und " + provider + " geöffnet. Dort einfügen und absenden."
      : "Auftrag kopiert. Der Browser hat das Öffnen blockiert – öffne " + provider + " über den Browser und füge den Auftrag ein.";
  } catch {
    copyStatus.textContent = opened
      ? provider + " ist geöffnet. Kopieren wurde blockiert; kehre zurück und kopiere den Auftrag manuell."
      : "Öffnen und Kopieren wurden blockiert. Nutze die Browserfreigabe oder kopiere den Chattext manuell.";
  }
}

document.querySelector("#new-chat").addEventListener("click", createConversation);
document.querySelector("#message-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;
  if (!activeConversation()) createConversation();
  if (addMessage("user", "Du", text)) {
    messageInput.value = "";
    startDoppelblick();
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
  if (!window.confirm("Dieses Gespräch und seine lokalen Nachrichten löschen?")) return;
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
document.querySelector("#start-doppelblick").addEventListener("click", startDoppelblick);
document.querySelector("#handoff-chatgpt").addEventListener("click", () => handoffTo("ChatGPT"));
document.querySelector("#handoff-claude").addEventListener("click", () => handoffTo("Claude"));

function compareStoredAnswers() {
  const conversation = activeConversation();
  const output = document.querySelector("#comparison-result");
  if (!conversation || !output) return;
  const latest = (author) => [...conversation.messages].reverse().find((message) => message.role === "assistant" && message.author === author);
  const chatgpt = latest("ChatGPT");
  const claude = latest("Claude");
  if (!chatgpt || !claude) {
    output.textContent = "Für den Vergleich benötige ich mindestens eine gespeicherte Antwort von ChatGPT und eine von Claude im aktuellen Gespräch.";
    return;
  }
  const result = compareAnswers(chatgpt.text, claude.text);
  const makeList = (items) => items.length ? items.map((item) => "• " + item).join("\n") : "• Keine zusätzlichen Aussagen erkannt.";
  output.textContent = [
    "LOKALER TEXTVERGLEICH – KEIN KI-KONSENS",
    "",
    "ÄHNLICHE AUSSAGEN (keine Wahrheitsprüfung)",
    result.shared.length
      ? result.shared.map((item) => "• ChatGPT: " + item.chatgpt + "\n  Claude: " + item.claude).join("\n")
      : "• Keine ausreichend ähnlichen Sätze erkannt.",
    "",
    "NUR IN DER CHATGPT-ANTWORT",
    makeList(result.onlyChatGPT),
    "",
    "NUR IN DER CLAUDE-ANTWORT",
    makeList(result.onlyClaude),
    "",
    "WICHTIG: Unterschiedliche Aussagen sind nicht automatisch Widersprüche. Ähnliche Aussagen sind nicht automatisch richtig. Prüfe Zahlen, Quellen, Bedingungen und Gegenbeispiele separat."
  ].join("\n");
}

document.querySelector("#compare-answers").addEventListener("click", compareStoredAnswers);

if (shouldCreateInitialConversation(activeId, storageLoadError, location.search)) createConversation();
else render();
if (storageLoadError) {
  copyStatus.textContent = "Speicherfehler: Die vorhandenen lokalen Daten konnten nicht gelesen werden und werden nicht überschrieben. Bitte keine neuen Gespräche anlegen und Safari-Website-Daten nicht löschen, bis der Speicherinhalt gesichert oder geprüft wurde.";
}
receiveDoppelblickResult();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      copyStatus.textContent = "Offline-Speicherung konnte nicht aktiviert werden.";
    });
  });
}
