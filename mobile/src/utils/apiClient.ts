import { Platform } from 'react-native';
import { Mood } from '../types';

export interface AnalysisResponse {
  analysis: {
    mood: Mood;
    confidence: number;
    explanation: string;
    summary: string;
  };
  model: string;
}

/**
 * Returns default API URL with Android emulator support.
 */
export function getApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  // Android emulator routes localhost to 10.0.2.2
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }
  return 'http://localhost:3000';
}

/**
 * Robust string content hashing to detect whether an entry has changed since its last analysis.
 */
export function computeContentHash(title: string, body: string): string {
  const normalized = `${title.trim()}|||${body.trim()}`;
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return String(hash);
}

export interface ThemeResult {
  theme: string;
  entryIds: string[];
  note: string;
}

export interface ReflectionResult {
  reflection: string;
  observations: string[];
  suggestion: string;
}

export interface AskResult {
  answer: string;
  sufficientEvidence: boolean;
  citations: { entryId: string; date: string }[];
  model: string;
}

export async function requestAskQuestion(
  question: string,
  entries: { id: string; date: string; text: string }[],
  timeoutMs = 45000
): Promise<AskResult> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/v1/ask`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, entries }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let msg = 'Failed to answer question';
      try {
        const err = await response.json();
        if (err?.error) msg = err.error;
      } catch {}
      throw new Error(msg);
    }

    return (await response.json()) as AskResult;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error('Answering timed out. Please verify your connection and try again.');
    }
    if (err.message && (err.message.includes('Network request failed') || err.message.includes('fetch'))) {
      throw new Error('Could not connect to the assistant service. Please check your backend status.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestBatchThemes(
  entries: { id: string; date: string; summary: string }[],
  timeoutMs = 45000
): Promise<{ themes: ThemeResult[]; model: string }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/v1/themes`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let msg = 'Failed to extract themes';
      try {
        const err = await response.json();
        if (err?.error) msg = err.error;
      } catch {}
      throw new Error(msg);
    }

    return (await response.json()) as { themes: ThemeResult[]; model: string };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestPeriodReflection(
  stats: {
    periodName: string;
    totalEntries: number;
    moodCounts: Record<string, number>;
    topTags?: string[];
    summaries: string[];
  },
  timeoutMs = 45000
): Promise<{ reflection: ReflectionResult; model: string }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/v1/reflection`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stats),
      signal: controller.signal,
    });

    if (!response.ok) {
      let msg = 'Failed to generate reflection';
      try {
        const err = await response.json();
        if (err?.error) msg = err.error;
      } catch {}
      throw new Error(msg);
    }

    return (await response.json()) as { reflection: ReflectionResult; model: string };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestEntryAnalysis(
  text: string,
  title?: string,
  timeoutMs = 45000
): Promise<AnalysisResponse> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/v1/analyze-entry`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        title: title || undefined,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errorMessage = 'Failed to analyze entry';
      try {
        const errJson = await response.json();
        if (errJson?.error) errorMessage = errJson.error;
      } catch {}
      throw new Error(errorMessage);
    }

    return (await response.json()) as AnalysisResponse;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error('Analysis timed out. Please check your network or try again.');
    }
    if (err.message && (err.message.includes('Network request failed') || err.message.includes('fetch'))) {
      throw new Error('Could not connect to AI service. Please verify your connection or server status.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

