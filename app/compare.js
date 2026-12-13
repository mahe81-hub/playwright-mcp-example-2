const MIN_SENTENCE_LENGTH = 24;
const MIN_TOKEN_LENGTH = 3;
const MATCH_THRESHOLD = 0.45;
const STOP_WORDS = new Set([
  "aber", "alle", "als", "also", "am", "an", "auch", "auf", "aus", "bei",
  "das", "dass", "dem", "den", "der", "des", "die", "dies", "diese", "dieser",
  "doch", "durch", "ein", "eine", "einem", "einen", "einer", "eines", "für",
  "hat", "haben", "ist", "im", "in", "mit", "nach", "nicht", "oder", "sich",
  "sind", "so", "um", "und", "von", "vor", "war", "werden", "wie", "wird",
  "zu", "zum", "zur"
]);

function normalizeSentence(value) {
  return String(value ?? "")
    .toLocaleLowerCase("de-DE")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function splitSentences(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= MIN_SENTENCE_LENGTH);
}

function tokens(value) {
  return new Set(
    normalizeSentence(value).split(/\s+/)
      .filter((word) => word.length >= MIN_TOKEN_LENGTH && !STOP_WORDS.has(word))
  );
}

function similarity(left, right) {
  const a = tokens(left);
  const b = tokens(right);
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

export function compareAnswers(chatgptText, claudeText) {
  const chatgpt = splitSentences(chatgptText);
  const claude = splitSentences(claudeText);
  const matchedClaude = new Set();
  const shared = [];
  const onlyChatGPT = [];

  for (const sentence of chatgpt) {
    let bestIndex = -1;
    let bestScore = 0;
    for (let index = 0; index < claude.length; index += 1) {
      if (matchedClaude.has(index)) continue;
      const score = similarity(sentence, claude[index]);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    }
    if (bestIndex >= 0 && bestScore >= MATCH_THRESHOLD) {
      matchedClaude.add(bestIndex);
      shared.push({ chatgpt: sentence, claude: claude[bestIndex], similarity: bestScore });
    } else {
      onlyChatGPT.push(sentence);
    }
  }

  return {
    shared,
    onlyChatGPT,
    onlyClaude: claude.filter((_, index) => !matchedClaude.has(index))
  };
}
