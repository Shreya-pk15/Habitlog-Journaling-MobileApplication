import { Entry } from '../db/types';

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'aren',
  'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for', 'from',
  'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself',
  'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me', 'more', 'most',
  'my', 'myself', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other',
  'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such',
  'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were',
  'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you',
  'your', 'yours', 'yourself', 'yourselves',
]);

const MONTH_NAMES: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

export interface DateFilterRange {
  startDate?: string; // 'YYYY-MM-DD'
  endDate?: string; // 'YYYY-MM-DD'
}

/**
 * Parses natural language date hints from user questions, e.g.:
 * - "last week"
 * - "this week"
 * - "in March" / "in October"
 * - "this month"
 * - "yesterday" / "today"
 */
export function parseDateHints(
  question: string,
  referenceDate: Date = new Date()
): DateFilterRange | null {
  const q = question.toLowerCase();

  const toKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (q.includes('today')) {
    const k = toKey(referenceDate);
    return { startDate: k, endDate: k };
  }

  if (q.includes('yesterday')) {
    const yest = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 1);
    const k = toKey(yest);
    return { startDate: k, endDate: k };
  }

  if (q.includes('last week')) {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 13);
    const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 7);
    return { startDate: toKey(start), endDate: toKey(end) };
  }

  if (q.includes('this week')) {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 6);
    return { startDate: toKey(start), endDate: toKey(referenceDate) };
  }

  if (q.includes('this month')) {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
    return { startDate: toKey(start), endDate: toKey(referenceDate) };
  }

  // Check month names like "in march", "in october", "during february"
  for (const [name, monthIndex] of Object.entries(MONTH_NAMES)) {
    const regex = new RegExp(`\\b(?:in|during|for)?\\s*${name}\\b`, 'i');
    if (regex.test(q)) {
      const year = referenceDate.getFullYear();
      const start = new Date(year, monthIndex, 1);
      const end = new Date(year, monthIndex + 1, 0);
      return { startDate: toKey(start), endDate: toKey(end) };
    }
  }

  return null;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

export interface RetrievedEntry {
  id: string;
  date: string;
  title: string;
  text: string;   // body + mood + tags combined — the full context sent to the AI
  score: number;
}

/**
 * Pure on-device BM25-style keyword scoring and retrieval.
 * Takes the top N (default 5-8) entries, trims text to a character cap (default 1200 chars).
 */
/**
 * Builds a rich text representation of an entry to send to the AI.
 * Includes body, mood label, notes, and tags so the model can answer
 * questions like "when did I feel calm?" even if the word "calm" only
 * appears in the mood field rather than the written body.
 */
function buildEntryText(e: Entry, charCap: number): string {
  const parts: string[] = [e.body.slice(0, charCap)];
  if (e.mood) parts.push(`[Mood: ${e.mood}]`);
  if (e.notes && e.notes.trim().length > 0) parts.push(`[Notes: ${e.notes.slice(0, 200)}]`);
  if (e.tags && e.tags.length > 0) parts.push(`[Tags: ${e.tags.join(', ')}]`);
  return parts.join(' ').slice(0, charCap);
}

export function retrieveRelevantEntries(
  entries: readonly Entry[],
  question: string,
  options: {
    maxEntries?: number;
    charCap?: number;
    referenceDate?: Date;
  } = {}
): RetrievedEntry[] {
  const maxEntries = options.maxEntries ?? 6;
  const charCap = options.charCap ?? 1200;
  const refDate = options.referenceDate ?? new Date();

  const dateHints = parseDateHints(question, refDate);

  // Filter entries if date hints apply
  let candidates = entries;
  if (dateHints) {
    candidates = candidates.filter((e) => {
      if (dateHints.startDate && e.entry_date < dateHints.startDate) return false;
      if (dateHints.endDate && e.entry_date > dateHints.endDate) return false;
      return true;
    });
    // If strict date filter leaves no candidates, fallback to all entries
    if (candidates.length === 0) {
      candidates = entries;
    }
  }

  const queryTokens = tokenize(question);
  if (queryTokens.length === 0) {
    // If no meaningful keyword, return most recent entries in date range
    return candidates.slice(0, maxEntries).map((e) => ({
      id: e.id,
      date: e.entry_date,
      title: e.title,
      text: buildEntryText(e, charCap),
      score: 1.0,
    }));
  }

  // Calculate inverse document frequency (IDF) approximation
  const docCount = Math.max(candidates.length, 1);
  const docFrequencies: Record<string, number> = {};

  const tokenizedDocs = candidates.map((e) => {
    const combined = `${e.title} ${e.body} ${(e.tags || []).join(' ')} ${e.mood || ''}`;
    const tokens = tokenize(combined);
    const tokenSet = new Set(tokens);
    for (const t of tokenSet) {
      docFrequencies[t] = (docFrequencies[t] ?? 0) + 1;
    }
    return { entry: e, tokens, length: tokens.length };
  });

  const avgDocLength =
    tokenizedDocs.reduce((acc, d) => acc + d.length, 0) / Math.max(tokenizedDocs.length, 1);

  const k1 = 1.2;
  const b = 0.75;

  const scored = tokenizedDocs.map(({ entry, tokens, length }) => {
    // Token frequencies in this document
    const tfMap: Record<string, number> = {};
    for (const t of tokens) {
      tfMap[t] = (tfMap[t] ?? 0) + 1;
    }

    let score = 0;
    for (const qt of queryTokens) {
      const tf = tfMap[qt] ?? 0;
      if (tf === 0) continue;

      const df = docFrequencies[qt] ?? 1;
      const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
      const termScore = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (length / Math.max(avgDocLength, 1)))));
      score += termScore;
    }

    // Boost if title matches
    const titleLower = entry.title.toLowerCase();
    for (const qt of queryTokens) {
      if (titleLower.includes(qt)) {
        score += 1.5;
      }
    }

    // Boost if mood matches
    if (entry.mood && queryTokens.includes(entry.mood.toLowerCase())) {
      score += 2.0;
    }

    return {
      id: entry.id,
      date: entry.entry_date,
      title: entry.title,
      text: buildEntryText(entry, charCap),
      score,
    };
  });

  // If date hints were provided, keep entries even if text score is 0.
  // If no date hints but all scores are 0, fall back to the most recent entries
  // so the AI always has something to look at and can make its own "insufficient" call.
  const hasAnyScore = scored.some((s) => s.score > 0);

  const matching = scored
    .filter((s) => {
      if (dateHints) return true;        // date-filtered: keep regardless of score
      if (hasAnyScore) return s.score > 0; // keyword hit: keep only positive scores
      return true;                        // no hits at all: keep everything for recency sort
    })
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date))
    .slice(0, maxEntries);

  return matching;
}
