// A small fuzzy matcher for the command menu. Substrings win, then
// subsequences that land on word starts and run consecutively ("rg" finds
// "Racing Generations", "tos" finds "TanayOS"). Returns the matched character
// positions so the UI can highlight them.

export type Match = { score: number; indices: number[] };

const isWordStart = (text: string, i: number) => i === 0 || /[\s\-—_/.(]/.test(text[i - 1]);

export function fuzzy(query: string, text: string): Match | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, indices: [] };
  const t = text.toLowerCase();

  const at = t.indexOf(q);
  if (at !== -1) {
    return {
      score: 100 + q.length * 4 + (isWordStart(text, at) ? 30 : 0) + (at === 0 ? 20 : 0) - at * 0.1,
      indices: Array.from({ length: q.length }, (_, k) => at + k),
    };
  }

  const chars = q.replace(/\s+/g, "");
  const indices: number[] = [];
  let score = 0;
  let from = 0;
  for (const c of chars) {
    // Prefer the next occurrence that starts a word; fall back to any.
    let i = -1;
    for (let j = from; j < t.length; j++) {
      if (t[j] !== c) continue;
      if (i === -1) i = j;
      if (isWordStart(text, j)) {
        i = j;
        break;
      }
    }
    if (i === -1) return null;
    const prev = indices[indices.length - 1];
    score += 1;
    if (prev !== undefined && i === prev + 1) score += 4;
    if (isWordStart(text, i)) score += 6;
    if (prev !== undefined) score -= Math.min(i - prev - 1, 6) * 0.5;
    indices.push(i);
    from = i + 1;
  }
  // Letters scattered across a long title aren't a match worth showing.
  if (score < chars.length * 3.5) return null;
  return { score, indices };
}
