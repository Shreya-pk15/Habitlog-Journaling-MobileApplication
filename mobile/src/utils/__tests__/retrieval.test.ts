import { parseDateHints, tokenize, retrieveRelevantEntries } from '../retrieval';
import { Entry } from '../../db/types';

describe('retrieval and date hints', () => {
  const refDate = new Date(2026, 9, 30); // 2026-10-30

  describe('parseDateHints', () => {
    test('parses today and yesterday', () => {
      const today = parseDateHints('What did I do today?', refDate);
      expect(today).toEqual({ startDate: '2026-10-30', endDate: '2026-10-30' });

      const yesterday = parseDateHints('How was my mood yesterday?', refDate);
      expect(yesterday).toEqual({ startDate: '2026-10-29', endDate: '2026-10-29' });
    });

    test('parses last week and this month', () => {
      const lastWeek = parseDateHints('What was stressed about last week?', refDate);
      expect(lastWeek?.startDate).toBe('2026-10-17');
      expect(lastWeek?.endDate).toBe('2026-10-23');

      const thisMonth = parseDateHints('My habits this month', refDate);
      expect(thisMonth?.startDate).toBe('2026-10-01');
      expect(thisMonth?.endDate).toBe('2026-10-30');
    });

    test('parses specific named months', () => {
      const inMarch = parseDateHints('Did I mention running in March?', refDate);
      expect(inMarch?.startDate).toBe('2026-03-01');
      expect(inMarch?.endDate).toBe('2026-03-31');
    });

    test('returns null when no date hints present', () => {
      expect(parseDateHints('What makes me feel creative?', refDate)).toBeNull();
    });
  });

  describe('retrieveRelevantEntries BM25-style keyword scoring', () => {
    const sampleEntries: Entry[] = [
      {
        id: 'e1',
        title: 'Morning Yoga and Meditation',
        body: 'Practiced deep breathing and yoga at sunrise. Felt immensely peaceful.',
        notes: '',
        mood: 'calm',
        mood_source: 'user',
        entry_date: '2026-10-10',
        created_at: 1,
        updated_at: 1,
        tags: ['yoga', 'morning'],
      },
      {
        id: 'e2',
        title: 'Project Deadline Stress',
        body: 'Heavy workload and approaching presentation deadline. Felt stressed and overwhelmed.',
        notes: '',
        mood: 'stressed',
        mood_source: 'user',
        entry_date: '2026-10-15',
        created_at: 2,
        updated_at: 2,
        tags: ['work', 'deadline'],
      },
      {
        id: 'e3',
        title: 'Coffee with Sarah',
        body: 'Met sarah for warm coffee. Talked about books and had lots of laughs.',
        notes: '',
        mood: 'happy',
        mood_source: 'user',
        entry_date: '2026-10-20',
        created_at: 3,
        updated_at: 3,
        tags: ['friends', 'coffee'],
      },
    ];

    test('ranks the most relevant entry highest for keyword queries', () => {
      const results = retrieveRelevantEntries(sampleEntries, 'When did I meditate and do yoga?');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('e1');
    });

    test('boosts matching mood keywords', () => {
      const results = retrieveRelevantEntries(sampleEntries, 'Why was I feeling stressed?');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe('e2');
    });

    test('trims entry text to character cap', () => {
      const results = retrieveRelevantEntries(sampleEntries, 'coffee', { charCap: 15 });
      expect(results.length).toBe(1);
      expect(results[0].text.length).toBeLessThanOrEqual(15);
    });

    test('filters candidates using date hints', () => {
      const results = retrieveRelevantEntries(
        sampleEntries,
        'What happened yesterday?',
        { referenceDate: new Date(2026, 9, 21) } // yesterday is 2026-10-20
      );
      expect(results.length).toBe(1);
      expect(results[0].id).toBe('e3');
    });
  });
});


describe('retrieveRelevantEntries — zero-score fallback', () => {
  const entries = [
    {
      id: 'f1', title: 'Sunday', body: 'Quiet day at home.', notes: '', mood: 'calm' as const,
      mood_source: 'user' as const, entry_date: '2026-10-19', created_at: 1, updated_at: 1, tags: [],
      ai_analysis: undefined,
    },
    {
      id: 'f2', title: 'Monday', body: 'Had a productive morning.', notes: '', mood: 'happy' as const,
      mood_source: 'user' as const, entry_date: '2026-10-20', created_at: 2, updated_at: 2, tags: [],
      ai_analysis: undefined,
    },
  ];

  test('returns most recent entries when all BM25 scores are zero (all-stopword question)', () => {
    // "how are you" → all stop words → all scores 0 → fallback kicks in
    const results = retrieveRelevantEntries(entries, 'how are you');
    expect(results.length).toBe(2);
  });

  test('returns scored entries when at least one keyword matches', () => {
    const results = retrieveRelevantEntries(entries, 'productive morning');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBe('f2');
  });
});
