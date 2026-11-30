import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { AIProvider, AIServiceError } from '../ai/provider.js';
import { GroqProvider } from '../ai/groq.js';

describe('Backend API & AI Provider', () => {
  let mockProvider: AIProvider;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    mockProvider = {
      analyzeEntry: vi.fn(),
      extractThemes: vi.fn(),
      generateReflection: vi.fn(),
      answerQuestion: vi.fn(),
    };
    app = createApp(mockProvider);
  });

  describe('GET /health', () => {
    it('returns 200 ok status', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.timestamp).toBeDefined();
    });
  });

  describe('POST /v1/analyze-entry validation', () => {
    it('returns 400 when text is missing or empty', async () => {
      const res = await request(app).post('/v1/analyze-entry').send({ text: '' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('returns 400 when text exceeds character limit', async () => {
      const longText = 'a'.repeat(15001);
      const res = await request(app).post('/v1/analyze-entry').send({ text: longText });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('returns 200 and passes combined text when input is valid', async () => {
      const sampleOutput = {
        mood: 'calm' as const,
        confidence: 0.9,
        explanation: 'The text describes a quiet evening walk in the park.',
        summary: 'A peaceful walk in the evening after work.',
      };

      vi.mocked(mockProvider.analyzeEntry).mockResolvedValueOnce({
        data: sampleOutput,
        model: 'test-model',
      });

      const res = await request(app)
        .post('/v1/analyze-entry')
        .send({ text: 'I had a quiet evening walk.', title: 'Evening' });

      expect(res.status).toBe(200);
      expect(res.body.analysis).toEqual(sampleOutput);
      expect(res.body.model).toBe('test-model');
      expect(mockProvider.analyzeEntry).toHaveBeenCalledWith(
        'Title: Evening\n\nI had a quiet evening walk.'
      );
    });

    it('maps AIServiceError correctly with status code and safe message', async () => {
      vi.mocked(mockProvider.analyzeEntry).mockRejectedValueOnce(
        new AIServiceError('The AI service timed out while analyzing your entry.', 504)
      );

      const res = await request(app)
        .post('/v1/analyze-entry')
        .send({ text: 'Some text' });

      expect(res.status).toBe(504);
      expect(res.body.error).toBe('The AI service timed out while analyzing your entry.');
    });
  });

  describe('POST /v1/themes validation & endpoint', () => {
    it('returns 400 when entries is missing or empty', async () => {
      const res = await request(app).post('/v1/themes').send({ entries: [] });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('returns 200 and passes entries to provider', async () => {
      const mockThemes = [
        {
          theme: 'Work Stress',
          entryIds: ['e1', 'e2'],
          note: 'Work-related workload mentioned frequently.',
        },
      ];

      vi.mocked(mockProvider.extractThemes).mockResolvedValueOnce({
        data: mockThemes,
        model: 'groq-model',
      });

      const res = await request(app)
        .post('/v1/themes')
        .send({
          entries: [
            { id: 'e1', date: '2026-10-20', summary: 'Busy day at the office.' },
            { id: 'e2', date: '2026-10-21', summary: 'Preparing for quarterly presentation.' },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.themes).toEqual(mockThemes);
    });
  });

  describe('POST /v1/reflection validation & endpoint', () => {
    it('returns 400 on invalid stats input', async () => {
      const res = await request(app).post('/v1/reflection').send({
        periodName: '',
        totalEntries: -1,
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('returns 200 with valid period reflection', async () => {
      const mockReflection = {
        reflection: 'This week showed a consistent sense of calm with bursts of productivity.',
        observations: [
          'You recorded 5 entries with predominantly calm moods.',
          'Evenings were often dedicated to personal hobbies.',
        ],
        suggestion: 'Consider keeping a 5-minute wind-down routine before sleep.',
      };

      vi.mocked(mockProvider.generateReflection).mockResolvedValueOnce({
        data: mockReflection,
        model: 'groq-model',
      });

      const res = await request(app)
        .post('/v1/reflection')
        .send({
          periodName: 'This Week',
          totalEntries: 5,
          moodCounts: { calm: 4, happy: 1 },
          summaries: ['Quiet day', 'Finished tasks'],
        });

      expect(res.status).toBe(200);
      expect(res.body.reflection).toEqual(mockReflection);
    });
  });

  describe('POST /v1/ask validation & citation filtering', () => {
    it('returns 400 on empty question', async () => {
      const res = await request(app).post('/v1/ask').send({
        question: '',
        entries: [],
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('returns sufficientEvidence: false when entries array is empty without calling provider', async () => {
      const res = await request(app).post('/v1/ask').send({
        question: 'What made me happy recently?',
        entries: [],
      });

      expect(res.status).toBe(200);
      expect(res.body.sufficientEvidence).toBe(false);
      expect(res.body.citations).toEqual([]);
      expect(mockProvider.answerQuestion).not.toHaveBeenCalled();
    });

    it('drops any citation with an entryId not present in the request', async () => {
      vi.mocked(mockProvider.answerQuestion).mockResolvedValueOnce({
        data: {
          answer: 'You felt calm during a walk in the park.',
          sufficientEvidence: true,
          citations: [
            { entryId: 'valid-entry-1', date: '2026-10-15' },
            { entryId: 'hallucinated-id', date: '2026-10-16' }, // unauthorized id
          ],
        },
        model: 'groq-model',
      });

      const res = await request(app).post('/v1/ask').send({
        question: 'When was I calm?',
        entries: [
          { id: 'valid-entry-1', date: '2026-10-15', text: 'I walked in the park and felt peaceful.' },
        ],
      });

      expect(res.status).toBe(200);
      expect(res.body.sufficientEvidence).toBe(true);
      expect(res.body.citations).toEqual([
        { entryId: 'valid-entry-1', date: '2026-10-15' },
      ]);
    });
  });

  describe('GroqProvider implementation with fetch mocks', () => {
    const providerConfig = {
      apiKey: 'test-key',
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'test-model',
      timeoutMs: 1000,
    };

    it('handles malformed JSON from model and throws 502 without inventing data', async () => {
      const groq = new GroqProvider(providerConfig);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'Not a JSON document at all' } }],
        }),
      } as any);

      await expect(groq.analyzeEntry('Hello')).rejects.toThrow(
        'AI provider generated malformed JSON.'
      );
    });

    it('handles model output failing schema validation (e.g. invalid mood) and throws 502', async () => {
      const groq = new GroqProvider(providerConfig);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  mood: 'ecstatic_unknown_mood', // Invalid enum value
                  confidence: 1.5, // Invalid > 1
                  explanation: 'Good',
                  summary: 'Short',
                }),
              },
            },
          ],
        }),
      } as any);

      await expect(groq.analyzeEntry('Hello')).rejects.toThrow(
        'AI output failed validation schema.'
      );
    });

    it('handles API timeout by throwing 504 AIServiceError', async () => {
      const groq = new GroqProvider({ ...providerConfig, timeoutMs: 10 });

      global.fetch = vi.fn().mockImplementation(
        () =>
          new Promise((_, reject) => {
            const err = new Error('AbortError');
            err.name = 'AbortError';
            setTimeout(() => reject(err), 20);
          })
      );

      await expect(groq.analyzeEntry('Hello')).rejects.toThrow(
        'The AI service timed out while analyzing your entry.'
      );
    });
  });
});

