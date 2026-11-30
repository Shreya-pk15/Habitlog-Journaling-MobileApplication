import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppText } from '../ui/AppText';
import { EntryCard } from './EntryCard';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { Entry } from '../../db/types';
import { getEntriesPerDay, getMoodPerDay } from '../../utils/stats';
import { toDateKey } from '../../utils/dates';
import { MOOD_EMOJIS, MOOD_LABELS } from '../../constants/moods';

interface CalendarViewProps {
  entries: readonly Entry[];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({ entries }: CalendarViewProps) {
  const router = useRouter();
  const { colors } = useTheme();

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));
  const [mode, setMode] = useState<'entries' | 'mood'>('entries');

  // Keep calendar synced to the most recent entry when entries load or a new entry is added
  const latestEntryId = entries[0]?.id;
  const latestEntryDate = entries[0]?.entry_date;
  useEffect(() => {
    if (!latestEntryDate) return;
    setSelectedDate(latestEntryDate);
    const [y, m] = latestEntryDate.split('-').map(Number);
    if (y && m) setCurrentDate(new Date(y, m - 1, 1));
  }, [latestEntryId, latestEntryDate]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  const monthLabel = useMemo(() => {
    return currentDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }, [currentDate]);

  const entriesPerDay = useMemo(() => getEntriesPerDay(entries), [entries]);
  const moodPerDay = useMemo(() => getMoodPerDay(entries), [entries]);

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  // Build grid of days
  const gridDays = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Sun
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: {
      key: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      dateKey: string;
    }[] = [];

    // Blank cells before month starts
    for (let i = 0; i < firstDayIndex; i++) {
      cells.push({
        key: `prev-${i}`,
        dayNumber: 0,
        isCurrentMonth: false,
        dateKey: '',
      });
    }

    // Days in current month
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateKey = toDateKey(dateObj);
      cells.push({
        key: dateKey,
        dayNumber: d,
        isCurrentMonth: true,
        dateKey,
      });
    }

    return cells;
  }, [year, month]);

  // Selected date entries
  const selectedEntries = useMemo(() => {
    return entries.filter((e) => e.entry_date === selectedDate);
  }, [entries, selectedDate]);

  return (
    <View style={{ gap: spacing.lg, paddingBottom: 100 }}>
      {/* Calendar Header with Controls */}
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable
            onPress={prevMonth}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={{ padding: spacing.sm }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </Pressable>

          <AppText variant="title" style={{ fontSize: 18 }}>
            {monthLabel}
          </AppText>

          <Pressable
            onPress={nextMonth}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={{ padding: spacing.sm }}
          >
            <Ionicons name="chevron-forward" size={22} color={colors.ink} />
          </Pressable>
        </View>

        {/* View Mode Toggle */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}>
          <Pressable
            onPress={() => setMode('entries')}
            accessibilityRole="tab"
            accessibilityLabel="Entries view"
            style={{
              paddingVertical: spacing.xs,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              backgroundColor: mode === 'entries' ? colors.accent : colors.surfaceAlt,
            }}
          >
            <AppText
              variant="caption"
              style={{
                color: mode === 'entries' ? colors.onAccent : colors.inkMuted,
                fontWeight: '600',
              }}
            >
              Entries view
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => setMode('mood')}
            accessibilityRole="tab"
            accessibilityLabel="Mood calendar view"
            style={{
              paddingVertical: spacing.xs,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              backgroundColor: mode === 'mood' ? colors.accent : colors.surfaceAlt,
            }}
          >
            <AppText
              variant="caption"
              style={{
                color: mode === 'mood' ? colors.onAccent : colors.inkMuted,
                fontWeight: '600',
              }}
            >
              Mood calendar
            </AppText>
          </Pressable>
        </View>

        {/* Weekday headers */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {WEEKDAYS.map((w) => (
            <View key={w} style={{ width: 40, alignItems: 'center' }}>
              <AppText variant="caption" tone="faint" style={{ fontWeight: '600' }}>
                {w}
              </AppText>
            </View>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {gridDays.map((cell) => {
            if (!cell.isCurrentMonth) {
              return <View key={cell.key} style={{ width: `${100 / 7}%`, height: 48 }} />;
            }

            const count = entriesPerDay[cell.dateKey] ?? 0;
            const mood = moodPerDay[cell.dateKey];
            const isSelected = selectedDate === cell.dateKey;
            const isToday = cell.dateKey === toDateKey(new Date());

            const accessibilityLabel = `${cell.dateKey}: ${count} ${
              count === 1 ? 'entry' : 'entries'
            }${mood ? `, mood: ${MOOD_LABELS[mood]}` : ''}${isToday ? ', today' : ''}${
              isSelected ? ', selected' : ''
            }`;

            return (
              <Pressable
                key={cell.key}
                onPress={() => setSelectedDate(cell.dateKey)}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                accessibilityState={{ selected: isSelected }}
                style={{
                  width: `${100 / 7}%`,
                  height: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSelected
                      ? colors.accent
                      : mode === 'mood' && mood
                      ? colors.mood[mood] + '40'
                      : 'transparent',
                    borderWidth: isToday ? 1.5 : 0,
                    borderColor: colors.accent,
                  }}
                >
                  {mode === 'mood' && mood ? (
                    <AppText style={{ fontSize: 18, lineHeight: 22 }}>
                      {MOOD_EMOJIS[mood]}
                    </AppText>
                  ) : (
                    <AppText
                      variant="caption"
                      style={{
                        fontWeight: isSelected || isToday ? '700' : '400',
                        color: isSelected
                          ? colors.onAccent
                          : isToday
                          ? colors.accent
                          : colors.ink,
                      }}
                    >
                      {cell.dayNumber}
                    </AppText>
                  )}

                  {/* Dot for entries */}
                  {mode === 'entries' && count > 0 && (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        width: 4,
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: isSelected ? colors.onAccent : colors.accent,
                      }}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Selected Day Entries Section */}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <AppText variant="heading">
            Entries for {selectedDate}
          </AppText>
          <AppText variant="caption" tone="faint">
            {selectedEntries.length} {selectedEntries.length === 1 ? 'entry' : 'entries'}
          </AppText>
        </View>

        {selectedEntries.length === 0 ? (
          <View
            style={{
              padding: spacing.xl,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
            }}
          >
            <AppText variant="bodySmall" tone="muted">
              No entries logged for this day.
            </AppText>
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            {selectedEntries.map((item) => (
              <EntryCard
                key={item.id}
                title={item.title || 'Untitled'}
                excerpt={item.body}
                dateLabel={item.entry_date}
                mood={item.mood}
                tags={item.tags}
                onPress={() => router.push(`/entry/${item.id}`)}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

