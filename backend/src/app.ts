import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AIProvider, AIServiceError } from './ai/provider.js';

const analyzeInputSchema = z.object({
  text: z.string().min(1, 'Entry text cannot be empty').max(15000, 'Entry exceeds maximum length of 15,000 characters'),
  title: z.string().max(300).optional(),
});

const themeEntryInputSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  summary: z.string().min(1).max(2000),
});

const themesRequestSchema = z.object({
  entries: z.array(themeEntryInputSchema).min(1, 'At least one entry is required').max(50, 'Batch capped at 50 entries'),
});

const reflectionRequestSchema = z.object({
  periodName: z.string().min(1),
  totalEntries: z.number().int().nonnegative(),
  moodCounts: z.record(z.number()),
  topTags: z.array(z.string()).optional(),
  summaries: z.array(z.string().max(2000)).max(30),
});

const askEntryInputSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  text: z.string().min(1).max(3000),
});

const askRequestSchema = z.object({
  question: z.string().min(1, 'Question cannot be empty').max(500),
  entries: z.array(askEntryInputSchema).max(15, 'At most 15 entries can be provided as context'),
});

export function createApp(aiProvider: AIProvider) {
  const app = express();

  // Security middleware
  app.use(helmet());
  app.use(cors());

  // Strict JSON payload body limit
  app.use(express.json({ limit: '64kb' }));

  // Global rate limiter: 100 requests per 15 minutes
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });
  app.use(globalLimiter);

  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Dedicated AI analysis rate limiter: 30 requests per minute
  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many analysis requests. Please wait a minute.' },
  });

  // Entry analysis endpoint
  app.post('/v1/analyze-entry', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parseResult = analyzeInputSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parseResult.error.issues.map((i) => i.message),
        });
        return;
      }

      const { text, title } = parseResult.data;
      const combinedText = title ? `Title: ${title}\n\n${text}` : text;

      const result = await aiProvider.analyzeEntry(combinedText);

      res.status(200).json({
        analysis: result.data,
        model: result.model,
      });
    } catch (err) {
      next(err);
    }
  });

  // Batch themes endpoint
  app.post('/v1/themes', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parseResult = themesRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parseResult.error.issues.map((i) => i.message),
        });
        return;
      }

      const result = await aiProvider.extractThemes(parseResult.data.entries);
      res.status(200).json({
        themes: result.data,
        model: result.model,
      });
    } catch (err) {
      next(err);
    }
  });

  // Aggregated period reflection endpoint
  app.post('/v1/reflection', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parseResult = reflectionRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parseResult.error.issues.map((i) => i.message),
        });
        return;
      }

      const result = await aiProvider.generateReflection(parseResult.data);
      res.status(200).json({
        reflection: result.data,
        model: result.model,
      });
    } catch (err) {
      next(err);
    }
  });

  // Question answering endpoint
  app.post('/v1/ask', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parseResult = askRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: 'Validation failed',
          details: parseResult.error.issues.map((i) => i.message),
        });
        return;
      }

      const { question, entries } = parseResult.data;

      // If no entries provided, return insufficient evidence immediately
      if (entries.length === 0) {
        res.status(200).json({
          answer: "I couldn't find any relevant entries in your journal to answer this question.",
          sufficientEvidence: false,
          citations: [],
          model: 'local-fallback',
        });
        return;
      }

      const result = await aiProvider.answerQuestion(question, entries);

      // Server-side safety: enforce that every citation references an entry sent in this request
      const allowedEntryIds = new Set(entries.map((e) => e.id));
      const sanitizedCitations = result.data.citations.filter((c) => allowedEntryIds.has(c.entryId));

      res.status(200).json({
        answer: result.data.answer,
        sufficientEvidence: result.data.sufficientEvidence,
        citations: sanitizedCitations,
        model: result.model,
      });
    } catch (err) {
      next(err);
    }
  });

  // Centralized safe error handler (does not leak stack traces or internal secrets)
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }

    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body exceeds maximum allowed size' });
      return;
    }

    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected internal server error occurred.' });
  });

  return app;
}

