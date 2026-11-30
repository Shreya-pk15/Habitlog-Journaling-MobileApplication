import type { Mood } from '../types';

export const MOOD_LABELS: Record<Mood, string> = {
  happy: 'Happy',
  calm: 'Calm',
  sad: 'Sad',
  anxious: 'Anxious',
  stressed: 'Stressed',
  frustrated: 'Frustrated',
  mixed: 'Mixed',
  unclear: 'Unclear',
};

export const MOOD_EMOJIS: Record<Mood, string> = {
  happy: '😊',
  calm: '😌',
  sad: '😢',
  anxious: '😰',
  stressed: '😫',
  frustrated: '😤',
  mixed: '😵‍💫',
  unclear: '🤔',
};
