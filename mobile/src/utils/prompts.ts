import { REFLECTION_PROMPTS } from '../constants/prompts';

/** Deterministic prompt for a given local date: same prompt all day, rotates daily. */
export function getDailyPrompt(date: Date = new Date()): string {
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  return REFLECTION_PROMPTS[dayNumber % REFLECTION_PROMPTS.length];
}
