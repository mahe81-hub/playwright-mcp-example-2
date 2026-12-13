const MIN_SENTENCE_LENGTH = 24;
const MIN_TOKEN_LENGTH = 3;
const MATCH_THRESHOLD = 0.52;

function normalizeSentence(value) {
  return String(value ?? "")
    .toLocaleLowerCase("de-DE")
    .replace(/[^\\p{L}\\p{N}]+/gu, " ")
    .trim();
}

function splitSentences(value) {
  return String(value ?? "")
    .replace(/\\r\\n?/g, "\\n")
    .split(/(?<=[.!?])\\s+|\\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= MIN_SENTENCE_LENGTH);
}

function similarity(left, right) {
  const a = new Set(normalizeSentence(left).split(/\\s+/).filter((word) => word.length >= MIN_TOKEN_LENGTH));
  const b = new Set(normalizeSentence(right).split(/\\s+/).filter((word) => word.length >= MIN_TOKEN_LENGTH));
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
