export function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatLongDate(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export interface DayCell {
  key: string; // YYYY-MM-DD (local)
  label: string; // single letter weekday
  isToday: boolean;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** The last `n` days ending today, oldest first. */
export function lastNDays(n: number, today: Date = new Date()): DayCell[] {
  const cells: DayCell[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    cells.push({
      key: toDateKey(d),
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      isToday: i === 0,
    });
  }
  return cells;
}
