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
document.querySelector("#copy-chatgpt").addEventListener("click", () => copyFor("ChatGPT"));
document.querySelector("#copy-claude").addEventListener("click", () => copyFor("Claude"));

function splitSentences(text) {
  return text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+|\n+/).map((part) => part.trim()).filter((part) => part.length >= 24);
}

function normalizeSentence(text) {
  return text.toLocaleLowerCase("de-DE").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function sentenceSimilarity(left, right) {
  const a = new Set(normalizeSentence(left).split(/\s+/).filter((word) => word.length > 2));
  const b = new Set(normalizeSentence(right).split(/\s+/).filter((word) => word.length > 2));
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

function compareStoredAnswers() {
  const conversation = activeConversation();
  const output = document.querySelector("#comparison-result");
  if (!conversation) return;
  const latest = (author) => [...conversation.messages].reverse().find((message) => message.role === "assistant" && message.author === author);
  const chatgpt = latest("ChatGPT");
  const claude = latest("Claude");
  if (!chatgpt || !claude) {
    output.textContent = "Für den Vergleich benötige ich mindestens eine gespeicherte Antwort von ChatGPT und eine von Claude im aktuellen Gespräch.";
    return;
  }
  const a = splitSentences(chatgpt.text);
  const b = splitSentences(claude.text);
  const matchedB = new Set();
  const shared = [];
  const onlyA = [];
  for (const sentence of a) {
    let bestIndex = -1;
    let bestScore = 0;
    for (let index = 0; index < b.length; index += 1) {
      if (matchedB.has(index)) continue;
      const score = sentenceSimilarity(sentence, b[index]);
      if (score > bestScore) { bestScore = score; bestIndex = index; }
    }
    if (bestIndex >= 0 && bestScore >= 0.48) {
      matchedB.add(bestIndex);
      shared.push({ left: sentence, right: b[bestIndex], score: bestScore });
    } else {
      onlyA.push(sentence);
    }
  }
  const onlyB = b.filter((_, index) => !matchedB.has(index));
  const makeList = (items) => items.length ? items.map((item) => "• " + item).join("\n") : "• Keine auffälligen zusätzlichen Aussagen erkannt.";
  const report = [
    "LOKALER TEXTVERGLEICH – KEIN KI-KONSENS",
    "",
    "ÜBEREINSTIMMUNGEN (ähnliche Formulierungen, keine Wahrheitsprüfung)",
    shared.length ? shared.map((item) => "• ChatGPT: " + item.left + "\n  Claude: " + item.right).join("\n") : "• Keine ausreichend ähnlichen Sätze erkannt.",
    "",
    "NUR IN DER CHATGPT-ANTWORT",
    makeList(onlyA),
    "",
    "NUR IN DER CLAUDE-ANTWORT",
    makeList(onlyB),
    "",
    "WICHTIG: Unterschiedliche Aussagen sind nicht automatisch Widersprüche. Ähnliche Aussagen sind nicht automatisch richtig. Prüfe Zahlen, Quellen, Bedingungen und Gegenbeispiele separat."
  ].join("\n");
  output.textContent = report;
}

document.querySelector("#compare-answers").addEventListener("click", compareStoredAnswers);

if (!activeId) createConversation();
else render();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      copyStatus.textContent = "Offline-Speicherung konnte nicht aktiviert werden.";
    });
  });
}
