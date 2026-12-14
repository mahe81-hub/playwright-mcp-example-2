import { compareAnswers } from "./compare.js";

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
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) =>
      item && typeof item.id === "string" && Array.isArray(item.messages)
    ).slice(0, MAX_CONVERSATIONS).map((item) => ({
      id: safeString(item.id, 80),
      title: safeString(item.title, 80) || "Neues Gespräch",
      updatedAt: safeTimestamp(item.updatedAt),
      messages: item.messages.slice(-MAX_MESSAGES_PER_CONVERSATION).flatMap((message) => {
        if (!message || typeof message !== "object" || !ALLOWED_ROLES.has(message.role)) return [];
        const text = safeString(message.text, 12000);
        if (!text) return [];
        return [{
          id: safeString(message.id, 80),
          role: message.role,
          author: safeString(message.author, 32) || "Unbekannt",
          text,
          createdAt: safeTimestamp(message.createdAt)
        }];
      })
    })).filter((item) => item.id);
  } catch {
    return [];
  }
}

function persist() {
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
  const transcript = conversation.messages.map((message) =>
    message.author + ":\n" + message.text
  ).join("\n\n").slice(-MAX_HANDOFF_CHARS);
  const returnUrl = new URL(location.href);
  returnUrl.search = "";
  returnUrl.hash = "";
  const callback = new URL(returnUrl.origin + returnUrl.pathname);
  callback.searchParams.set("doppelblick_conversation", conversation.id);
  const cancelledCallback = new URL(callback);
  cancelledCallback.searchParams.set("doppelblick_cancelled", "1");
  const errorCallback = new URL(callback);
  errorCallback.searchParams.set("doppelblick_failed", "1");
  const payload = JSON.stringify({
    question: transcript,
    conversationId: conversation.id
  });
  const shortcutUrl = "shortcuts://x-callback-url/run-shortcut"
    + "?name=Doppelblick&input=text&text=" + encodeURIComponent(payload)
    + "&x-success=" + encodeURIComponent(callback.toString())
    + "&x-cancel=" + encodeURIComponent(cancelledCallback.toString())
    + "&x-error=" + encodeURIComponent(errorCallback.toString());
  copyStatus.textContent = "Öffne den iPhone-Kurzbefehl „Doppelblick“ …";
  // This navigation is intentionally triggered directly by the user's tap.
  location.href = shortcutUrl;
}

function receiveDoppelblickResult() {
  const params = new URLSearchParams(location.search);
  const result = params.get("result") ?? params.get("doppelblick_result");
  const error = params.get("errorMessage");
  const cancelled = params.has("doppelblick_cancelled");
  const failed = params.has("doppelblick_failed");
  const question = params.get("doppelblick_question");
  const conversationId = params.get("doppelblick_conversation");
  if (conversationId && conversations.some((item) => item.id === conversationId)) {
    activeId = conversationId;
  }
  if (error || failed) {
    copyStatus.textContent = "Der iPhone-Kurzbefehl ist fehlgeschlagen: " + (error || "Unbekannter Fehler.");
  } else if (cancelled) {
    copyStatus.textContent = "Der Doppelblick-Durchlauf wurde abgebrochen.";
  } else if (!result) {
    return;
  }
  if (!result) {
    for (const key of ["doppelblick_cancelled", "doppelblick_failed", "errorMessage", "doppelblick_conversation"]) params.delete(key);
    const remaining = params.toString();
    history.replaceState({}, "", location.pathname + (remaining ? "?" + remaining : "") + location.hash);
    return;
  }
  if (!activeConversation()) createConversation();
  if (question && !activeConversation().messages.some((message) => message.role === "user" && message.text === question)) {
    addMessage("user", "Du", question);
  }
  if (!addMessage("assistant", "Doppelblick · KI-Gegenprüfung", result)) {
    copyStatus.textContent = "Die Schlussantwort konnte nicht gespeichert werden. Sie bleibt in der Rücksprungadresse erhalten; prüfe den lokalen Speicher oder starte ein neues Gespräch.";
    return;
  }
  params.delete("result");
  params.delete("doppelblick_result");
  params.delete("doppelblick_question");
  params.delete("doppelblick_conversation");
  params.delete("doppelblick_cancelled");
  params.delete("doppelblick_failed");
  params.delete("errorMessage");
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

if (!activeId) createConversation();
else render();
receiveDoppelblickResult();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      copyStatus.textContent = "Offline-Speicherung konnte nicht aktiviert werden.";
    });
  });
}
