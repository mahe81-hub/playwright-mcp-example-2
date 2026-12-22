const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES_PER_CONVERSATION = 200;
const MAX_MESSAGE_LENGTH = 12000;
const MAX_CONVERSATION_ID_LENGTH = 80;
const MAX_TITLE_LENGTH = 80;
const MAX_AUTHOR_LENGTH = 32;
const ALLOWED_ROLES = new Set(["user", "assistant", "note"]);

export function parseConversations(raw) {
  if (raw === null) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length > MAX_CONVERSATIONS) {
    throw new TypeError("Ungültiges Gesprächsformat oder unerwartet viele Gespräche");
  }

  const conversationIds = new Set();
  for (const item of parsed) {
    if (!item || typeof item.id !== "string" || !item.id
      || item.id.length > MAX_CONVERSATION_ID_LENGTH
      || conversationIds.has(item.id)
      || !Array.isArray(item.messages)
      || item.messages.length > MAX_MESSAGES_PER_CONVERSATION
      || (typeof item.title === "string" && item.title.length > MAX_TITLE_LENGTH)) {
      throw new TypeError("Ungültiger oder doppelter Gesprächseintrag");
    }
    conversationIds.add(item.id);

    for (const message of item.messages) {
      if (!message || typeof message !== "object"
        || !ALLOWED_ROLES.has(message.role)
        || typeof message.text !== "string" || !message.text
        || message.text.length > MAX_MESSAGE_LENGTH
        || (typeof message.id === "string" && message.id.length > MAX_CONVERSATION_ID_LENGTH)
        || (typeof message.author === "string" && message.author.length > MAX_AUTHOR_LENGTH)) {
        throw new TypeError("Ungültiger oder zu langer Nachrichteneintrag");
      }
    }
  }

  return parsed.map((item) => ({
    id: item.id,
    title: typeof item.title === "string" && item.title ? item.title : "Neues Gespräch",
    updatedAt: item.updatedAt,
    messages: item.messages.map((message) => ({
      id: typeof message.id === "string" ? message.id : "",
      role: message.role,
      author: typeof message.author === "string" && message.author ? message.author : "Unbekannt",
      text: message.text,
      createdAt: message.createdAt
    }))
  }));
}
