import { z } from 'zod';

export const MOODS = [
  'happy',
  'sad',
  'anxious',
  'stressed',
  'calm',
  'frustrated',
  'mixed',
  'unclear',
] as const;

export type Mood = (typeof MOODS)[number];

export const entryAnalysisOutputSchema = z.object({
  mood: z.enum(MOODS),
  confidence: z.number().min(0).max(1),
  explanation: z.string().min(1),
  summary: z.string().min(1),
});

export type EntryAnalysisOutput = z.infer<typeof entryAnalysisOutputSchema>;

// Batch themes schema
export const themeItemSchema = z.object({
  theme: z.string().min(1),
  entryIds: z.array(z.string()).min(1),
  note: z.string().min(1),
});

export const themesOutputSchema = z.array(themeItemSchema);
export type ThemeItem = z.infer<typeof themeItemSchema>;

// Period reflection schema
export const reflectionOutputSchema = z.object({
  reflection: z.string().min(1),
  observations: z.array(z.string().min(1)).min(2).max(3),
  suggestion: z.string().min(1),
});
export type ReflectionOutput = z.infer<typeof reflectionOutputSchema>;

export interface ThemeInputEntry {
  id: string;
  date: string;
  summary: string;
}

export interface ReflectionInputStats {
  periodName: string;
  totalEntries: number;
  moodCounts: Record<string, number>;
  topTags?: string[];
  summaries: string[];
}

// Ask question schema
export const citationSchema = z.object({
  entryId: z.string().min(1),
  date: z.string().min(1),
});

export const askOutputSchema = z.object({
  answer: z.string().min(1),
  sufficientEvidence: z.boolean(),
  citations: z.array(citationSchema),
});

export type Citation = z.infer<typeof citationSchema>;
export type AskOutput = z.infer<typeof askOutputSchema>;

export interface AskInputEntry {
  id: string;
  date: string;
  text: string;
}

export interface AIProvider {
  analyzeEntry(entryText: string): Promise<{
    data: EntryAnalysisOutput;
    model: string;
  }>;
  extractThemes(entries: ThemeInputEntry[]): Promise<{
    data: ThemeItem[];
    model: string;
  }>;
  generateReflection(stats: ReflectionInputStats): Promise<{
    data: ReflectionOutput;
    model: string;
  }>;
  answerQuestion(
    question: string,
    entries: AskInputEntry[]
  ): Promise<{
    data: AskOutput;
    model: string;
  }>;
}

export class AIServiceError extends Error {
  constructor(message: string, public readonly statusCode: number = 502) {
    super(message);
    this.name = 'AIServiceError';
  }
}

