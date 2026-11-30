import {
  AIProvider,
  AIServiceError,
  entryAnalysisOutputSchema,
  EntryAnalysisOutput,
  ThemeInputEntry,
  ThemeItem,
  themesOutputSchema,
  ReflectionInputStats,
  ReflectionOutput,
  reflectionOutputSchema,
  AskInputEntry,
  AskOutput,
  askOutputSchema,
} from './provider.js';

export interface GroqProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

const SYSTEM_PROMPT = `You are a thoughtful reflection assistant for a personal journal.
Analyze the user's journal entry to provide an emotional reflection and a brief factual summary.

IMPORTANT GUIDELINES:
1. This is NOT a clinical, psychological, or medical assessment or diagnosis.
2. The explanation MUST be phrased purely as an objective, gentle observation about the words and tone in the text (e.g., "The text expresses feeling overwhelmed by coursework...", "Your reflection mentions feeling content after spending time outside...").
3. Mood must be one of: happy, sad, anxious, stressed, calm, frustrated, mixed, unclear.
4. Summary must be concise (at most 2 sentences).
5. Output MUST be valid JSON adhering strictly to this schema:
{
  "mood": "happy" | "sad" | "anxious" | "stressed" | "calm" | "frustrated" | "mixed" | "unclear",
  "confidence": number between 0 and 1,
  "explanation": "string observation",
  "summary": "at most 2 sentences summarizing the text"
}`;

const THEMES_SYSTEM_PROMPT = `You are a pattern-recognition assistant for a personal journal.
Identify recurring themes across a batch of journal entries.

IMPORTANT GUIDELINES:
1. Return JSON containing an array of theme objects:
   [
     {
       "theme": "short name of theme (e.g. Work Stress, Sleep & Energy, Creative Projects)",
       "entryIds": ["array of exact ids of entries belonging to this theme"],
       "note": "a gentle 1-2 sentence non-clinical observation about how this theme appears"
     }
   ]
2. You MUST ONLY use entry IDs that were provided in the input. Never invent an id.
3. Keep observations grounded in what the user explicitly wrote. No medical or psychiatric terminology.
4. Ensure the output is strictly valid JSON under a top-level key "themes": { "themes": [...] }.`;

const REFLECTION_SYSTEM_PROMPT = `You are a warm, supportive personal growth guide reviewing a user's recent journal period.
Provide a thoughtful summary reflection, 2 to 3 observations, and 1 gentle, actionable suggestion.

IMPORTANT GUIDELINES:
1. Strictly avoid clinical, psychiatric, or diagnostic language (no mentions of depression, anxiety disorders, therapy recommendations, etc.).
2. The tone must be encouraging, reflective, and conversational.
3. Output MUST be valid JSON conforming to:
{
  "reflection": "A 2-3 sentence overarching reflection on the period.",
  "observations": ["Observation 1", "Observation 2", "Optional Observation 3"],
  "suggestion": "One small, friendly, low-pressure idea for the upcoming period."
}`;

const ASK_SYSTEM_PROMPT = `You are a warm, helpful personal journal assistant. Your job is to answer the user's question using the journal entries provided below.

GUIDELINES:
1. Base your answer primarily on the provided journal entries. Use the mood labels, tags, body text, and notes.
2. If the entries contain relevant information — even partial — use it to give the best answer you can. Cite the specific entry dates.
3. Only set "sufficientEvidence" to false when the entries genuinely contain NO relevant information about the topic at all.
4. If you find partial evidence, still set "sufficientEvidence" to true and note what you found and what is unclear.
5. Keep a warm, personal, non-clinical tone.
6. Output MUST be valid JSON:
{
  "answer": "Your answer based on the entries, or a kind note if truly no relevant entries exist.",
  "sufficientEvidence": true or false,
  "citations": [
    { "entryId": "id_from_provided_entries", "date": "YYYY-MM-DD" }
  ]
}`;

export class GroqProvider implements AIProvider {
  constructor(private readonly config: GroqProviderConfig) { }

  private async fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(url, {
        ...options,
        signal: controller.signal,
      });
    } catch (err: any) {
      if (err.name === 'AbortError') {
        throw new AIServiceError('The AI service timed out while analyzing your entry.', 504);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private async executeCall(entryText: string): Promise<{ data: EntryAnalysisOutput; model: string }> {
    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    let response: Response;
    try {
      response = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: entryText },
            ],
            temperature: 0.2,
          }),
        },
        this.config.timeoutMs
      );
    } catch (err: any) {
      if (err instanceof AIServiceError) throw err;
      throw new AIServiceError('Unable to connect to the AI service. Please check your connection.', 502);
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new AIServiceError('AI service authentication failed. Please verify API configuration.', 502);
      }
      if (response.status === 429) {
        throw new AIServiceError('AI service rate limit exceeded. Please try again shortly.', 429);
      }
      throw new AIServiceError('The AI provider returned an error processing the entry.', 502);
    }

    let rawJson: any;
    try {
      rawJson = await response.json();
    } catch {
      throw new AIServiceError('Received an invalid response format from the AI provider.', 502);
    }

    const content = rawJson?.choices?.[0]?.message?.content;
    if (!content) {
      throw new AIServiceError('No analysis generated by the AI provider.', 502);
    }

    let parsedContent: any;
    try {
      parsedContent = JSON.parse(content);
    } catch {
      throw new AIServiceError('AI provider generated malformed JSON.', 502);
    }

    const validated = entryAnalysisOutputSchema.safeParse(parsedContent);
    if (!validated.success) {
      throw new AIServiceError('AI output failed validation schema.', 502);
    }

    return {
      data: validated.data,
      model: this.config.model,
    };
  }

  async analyzeEntry(entryText: string): Promise<{ data: EntryAnalysisOutput; model: string }> {
    try {
      return await this.executeCall(entryText);
    } catch (firstError) {
      // If it timed out or was a rate limit, don't spam retry; for other transient failures, retry once
      if (firstError instanceof AIServiceError && (firstError.statusCode === 504 || firstError.statusCode === 429)) {
        throw firstError;
      }
      try {
        return await this.executeCall(entryText);
      } catch (retryError) {
        if (retryError instanceof AIServiceError) {
          throw retryError;
        }
        throw new AIServiceError('Failed to analyze entry after retry.', 502);
      }
    }
  }

  async extractThemes(entries: ThemeInputEntry[]): Promise<{ data: ThemeItem[]; model: string }> {
    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const inputEntriesJson = JSON.stringify(entries, null, 2);

    const callApi = async () => {
      const response = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: THEMES_SYSTEM_PROMPT },
              { role: 'user', content: `Here is the batch of entries:\n${inputEntriesJson}` },
            ],
            temperature: 0.3,
          }),
        },
        this.config.timeoutMs
      );

      if (!response.ok) {
        throw new AIServiceError('AI provider returned an error processing themes.', 502);
      }

      const raw = await response.json();
      const content = raw?.choices?.[0]?.message?.content;
      if (!content) {
        throw new AIServiceError('No theme content returned by AI.', 502);
      }

      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch {
        throw new AIServiceError('AI returned invalid JSON for themes.', 502);
      }

      // Allow either { themes: [...] } or top-level [...]
      const items = Array.isArray(parsed) ? parsed : parsed.themes || [];
      const validated = themesOutputSchema.safeParse(items);
      if (!validated.success) {
        throw new AIServiceError('AI theme output did not match required schema.', 502);
      }

      // Reject any entryId that was not sent in input
      const allowedIds = new Set(entries.map((e) => e.id));
      for (const t of validated.data) {
        for (const id of t.entryIds) {
          if (!allowedIds.has(id)) {
            throw new AIServiceError(`AI hallucinated unknown entry id: ${id}`, 502);
          }
        }
      }

      return {
        data: validated.data,
        model: this.config.model,
      };
    };

    try {
      return await callApi();
    } catch (err) {
      if (err instanceof AIServiceError && (err.statusCode === 504 || err.statusCode === 429)) throw err;
      return await callApi(); // One retry
    }
  }

  async generateReflection(stats: ReflectionInputStats): Promise<{ data: ReflectionOutput; model: string }> {
    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    const userMessage = [
      `Period: ${stats.periodName}`,
      `Total entries: ${stats.totalEntries}`,
      `Mood breakdown: ${JSON.stringify(stats.moodCounts)}`,
      stats.topTags?.length ? `Top tags: ${stats.topTags.join(', ')}` : null,
      stats.summaries.length
        ? `Entry summaries:\n${stats.summaries.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
        : null,
    ]
      .filter(Boolean)
      .join('\n');

    const callApi = async () => {
      const response = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: REFLECTION_SYSTEM_PROMPT },
              { role: 'user', content: userMessage },
            ],
            temperature: 0.4,
          }),
        },
        this.config.timeoutMs
      );

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new AIServiceError('AI service authentication failed. Please verify API configuration.', 502);
        }
        if (response.status === 429) {
          throw new AIServiceError('AI service rate limit exceeded. Please try again shortly.', 429);
        }
        throw new AIServiceError('AI provider returned an error generating reflection.', 502);
      }

      const raw = await response.json();
      const content = raw?.choices?.[0]?.message?.content;
      if (!content) {
        throw new AIServiceError('No reflection content returned by AI.', 502);
      }

      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch {
        throw new AIServiceError('AI returned invalid JSON for reflection.', 502);
      }

      const validated = reflectionOutputSchema.safeParse(parsed);
      if (!validated.success) {
        throw new AIServiceError('AI reflection output did not match required schema.', 502);
      }

      return {
        data: validated.data,
        model: this.config.model,
      };
    };

    try {
      return await callApi();
    } catch (err) {
      if (err instanceof AIServiceError && (err.statusCode === 504 || err.statusCode === 429)) throw err;
      return await callApi(); // One retry
    }
  }

  async answerQuestion(
    question: string,
    entries: AskInputEntry[]
  ): Promise<{ data: AskOutput; model: string }> {
    const url = `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const inputEntriesJson = JSON.stringify(entries, null, 2);

    const callApi = async () => {
      const response = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: ASK_SYSTEM_PROMPT },
              {
                role: 'user',
                content: `Question: "${question}"\n\nProvided journal entries:\n${inputEntriesJson}`,
              },
            ],
            temperature: 0.2,
          }),
        },
        this.config.timeoutMs
      );

      if (!response.ok) {
        throw new AIServiceError('AI provider returned an error processing question.', 502);
      }

      const raw = await response.json();
      const content = raw?.choices?.[0]?.message?.content;
      if (!content) {
        throw new AIServiceError('No answer content returned by AI.', 502);
      }

      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch {
        throw new AIServiceError('AI returned invalid JSON for question answering.', 502);
      }

      const validated = askOutputSchema.safeParse(parsed);
      if (!validated.success) {
        throw new AIServiceError('AI answer output failed schema validation.', 502);
      }

      // Filter and validate citations: strictly drop/reject hallucinated IDs
      const allowedIds = new Set(entries.map((e) => e.id));
      const validCitations = validated.data.citations.filter((c) => allowedIds.has(c.entryId));

      // If citations had unauthorized IDs or was empty when sufficientEvidence is true, ensure integrity
      return {
        data: {
          ...validated.data,
          citations: validCitations,
        },
        model: this.config.model,
      };
    };

    try {
      return await callApi();
    } catch (err) {
      if (err instanceof AIServiceError && (err.statusCode === 504 || err.statusCode === 429)) throw err;
      return await callApi(); // One retry
    }
  }
}

