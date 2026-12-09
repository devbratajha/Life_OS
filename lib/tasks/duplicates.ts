/**
 * Duplicate detection for the review queue: warns when an AI suggestion
 * looks like a task the user already has.
 */

const STOP_WORDS = new Set(["a", "an", "the", "my", "to", "for", "of", "on", "by", "and", "your", "our", "please"]);

export function titleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w));
}

export function titleSimilarity(a: string, b: string): number {
  const ta = new Set(titleTokens(a));
  const tb = new Set(titleTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

interface Comparable {
  id: string;
  title: string;
  due_date: string | null;
}

/**
 * Returns the existing task this candidate most likely duplicates, or null.
 * Similar titles count as duplicates when deadlines match or either is missing.
 */
export function findDuplicate<T extends Comparable>(candidate: Comparable, existing: T[], threshold = 0.75): T | null {
  let best: T | null = null;
  let bestScore = threshold;
  for (const e of existing) {
    if (e.id === candidate.id) continue;
    if (candidate.due_date && e.due_date && candidate.due_date !== e.due_date) continue;
    const score = titleSimilarity(candidate.title, e.title);
    if (score >= bestScore) {
      best = e;
      bestScore = score;
    }
  }
  return best;
}
