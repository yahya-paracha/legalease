import crypto from "node:crypto";

export const RAG_VECTOR_DIMENSIONS = 768;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for",
  "from", "has", "have", "had", "how", "i", "if", "in", "into", "is", "it",
  "its", "may", "me", "my", "no", "not", "of", "on", "or", "our", "shall",
  "should", "so", "some", "such", "than", "that", "the", "their", "them",
  "then", "there", "these", "they", "this", "to", "under", "up", "upon", "us",
  "was", "we", "were", "what", "when", "where", "which", "who", "whom", "why",
  "will", "with", "would", "you", "your", "any", "all", "been", "being", "but",
  "each", "either", "every", "other", "over", "same", "than", "very", "also",
]);

function hashFeature(feature: string, dims: number): { index: number; sign: number } {
  const digest = crypto.createHash("sha256").update(feature).digest();
  const index = digest.readUInt16BE(0) % dims;
  const sign = (digest.readUInt8(2) & 1) === 0 ? 1 : -1;
  return { index, sign };
}

/**
 * Generates a normalized 768-dimensional semantic/lexical feature-hash vector
 * optimized for Pakistani legal statutes, section numbers, and legal phrases.
 */
export function vectorizeText(text: string, dims = RAG_VECTOR_DIMENSIONS): number[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const rawTokens = cleaned.split(" ").filter(Boolean);
  const tokens = rawTokens.filter(
    (t) => (t.length > 2 || /^\d+$/.test(t)) && !STOP_WORDS.has(t)
  );
  const activeTokens = tokens.length > 0 ? tokens : rawTokens;

  const vec = new Float32Array(dims);

  for (let i = 0; i < activeTokens.length; i++) {
    const tok = activeTokens[i];
    // Boost legal section/article numbers and stem-like prefixes
    const weight = /^\d+$/.test(tok) ? 1.35 : 1.0;
    const { index, sign } = hashFeature(`u:${tok}`, dims);
    vec[index] += sign * weight;

    // 4-char prefix for morphological similarity (e.g. arrest/arrested/arresting)
    if (tok.length >= 5 && !/^\d+$/.test(tok)) {
      const stem = hashFeature(`s:${tok.slice(0, 5)}`, dims);
      vec[stem.index] += stem.sign * 0.45;
    }

    // Adjacent bigram for legal phrases (e.g. "article 10", "domestic violence", "fundamental rights")
    if (i + 1 < activeTokens.length) {
      const bg = hashFeature(`b:${tok}_${activeTokens[i + 1]}`, dims);
      vec[bg.index] += bg.sign * 0.85;
    }
  }

  let normSq = 0;
  for (let i = 0; i < dims; i++) {
    normSq += vec[i] * vec[i];
  }
  const mag = Math.sqrt(normSq) || 1;

  const out = new Array<number>(dims);
  for (let i = 0; i < dims; i++) {
    out[i] = Number((vec[i] / mag).toFixed(6));
  }
  return out;
}

export function toPgVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}
