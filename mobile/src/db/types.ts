import { Mood } from '../types';

export type MoodSource = 'user' | 'ai';

export interface AIAnalysis {
  entry_id: string; // PK
  mood: Mood;
  confidence: number;
  explanation: string;
  summary: string;
  model: string;
  content_hash: string;
  analyzed_at: number; // unix epoch ms
}

export interface InsightsCache {
  period_type: 'week' | 'month';
  period_start: string; // 'YYYY-MM-DD'
  kind: 'themes' | 'reflection';
  payload: string; // JSON stringified data
  content_hash: string;
  created_at: number; // unix epoch ms
}

export interface ChatMessage {
  id: string; // uuid
  role: 'user' | 'assistant';
  content: string;
  sufficient_evidence?: boolean;
  citations?: { entryId: string; date: string }[];
  sent_entries_count?: number;
  created_at: number; // ms timestamp
}

export type MetricsEventType =
  | 'entry_created'
  | 'ai_mood_suggested'
  | 'ai_mood_accepted'
  | 'ai_mood_changed'
  | 'reflection_viewed'
  | 'reflection_rated'
  | 'ask_question_sent'
  | 'ask_answer_rated';

export interface MetricsEventMeta {
  entryId?: string;
  suggestedMood?: Mood;
  chosenMood?: Mood;
  rating?: number; // e.g. 1-5 for reflection, 1 (up) or -1 (down) for ask
  flagUnsupported?: boolean;
  count?: number;
  periodType?: 'week' | 'month';
  sufficientEvidence?: boolean;
}

export interface MetricsEvent {
  id: string;
  type: MetricsEventType;
  created_at: number;
  meta: string; // JSON string of MetricsEventMeta
}

export interface Entry {
  id: string; // uuid
  title: string;
  body: string;
  notes: string;
  mood: Mood | null;
  mood_source: MoodSource | null;
  entry_date: string; // 'YYYY-MM-DD' local
  created_at: number; // unix epoch ms
  updated_at: number; // unix epoch ms
  tags: string[];
  ai_analysis?: AIAnalysis | null;
}

export interface EntryRow {
  id: string;
  title: string;
  body: string;
  notes: string;
  mood: string | null;
  mood_source: string | null;
  entry_date: string;
  created_at: number;
  updated_at: number;
}

export interface TagRow {
  id: number;
  name: string;
}

export interface Draft {
  key: string;
  payload: string; // JSON encoded draft
  updated_at: number;
}

export interface DraftPayload {
  title: string;
  body: string;
  notes: string;
  mood: Mood | null;
  tags: string[];
}

export interface CreateEntryInput {
  id?: string;
  title?: string;
  body: string;
  notes?: string;
  mood?: Mood | null;
  mood_source?: MoodSource | null;
  entry_date?: string; // 'YYYY-MM-DD' defaults to today local
  tags?: string[];
}

export interface UpdateEntryInput {
  title?: string;
  body?: string;
  notes?: string;
  mood?: Mood | null;
  mood_source?: MoodSource | null;
  entry_date?: string;
  tags?: string[];
}

export interface ListEntriesFilter {
  search?: string;
  tags?: string[];
  mood?: Mood | null;
  startDate?: string; // 'YYYY-MM-DD'
  endDate?: string; // 'YYYY-MM-DD'
  limit?: number;
  offset?: number;
}

