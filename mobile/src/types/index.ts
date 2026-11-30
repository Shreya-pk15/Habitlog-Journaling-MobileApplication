export const MOODS = [
  'happy',
  'calm',
  'sad',
  'anxious',
  'stressed',
  'frustrated',
  'mixed',
  'unclear',
] as const;

export type Mood = (typeof MOODS)[number];
