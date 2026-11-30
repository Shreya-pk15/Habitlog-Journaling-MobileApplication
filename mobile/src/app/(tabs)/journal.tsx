import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Screen } from '../../components/ui/Screen';
import { AppText } from '../../components/ui/AppText';
import { EmptyState } from '../../components/ui/EmptyState';
import { PressableScale } from '../../components/ui/PressableScale';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EntryCard } from '../../components/journal/EntryCard';
import { CalendarView } from '../../components/journal/CalendarView';
import { FilterSheet, FilterState } from '../../components/journal/FilterSheet';
import { Chip } from '../../components/ui/Chip';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { useEntries } from '../../db/EntriesContext';
import { Entry } from '../../db/types';
import { MOOD_LABELS } from '../../constants/moods';

const JOURNAL_VIEWS = [
  { value: 'list', label: 'List' },
  { value: 'calendar', label: 'Calendar' },
] as const;

export default function JournalScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { entries, tags, isLoading, error, refresh, searchEntries } = useEntries();

  const [activeTab, setActiveTab] = useState<'list' | 'calendar'>('list');
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    tags: [],
    mood: null,
    startDate: '',
    endDate: '',
  });

  const [filteredEntries, setFilteredEntries] = useState<Entry[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Check if any filter is active
  const hasActiveFilters = useMemo(() => {
    return Boolean(
      filters.search.trim() ||
        filters.tags.length > 0 ||
        filters.mood !== null ||
        filters.startDate ||
        filters.endDate
    );
  }, [filters]);

  // Filter entries in-memory for instant, reliable search across title, body, notes, mood, and tags
  useEffect(() => {
    if (!hasActiveFilters) {
      setFilteredEntries(entries);
      setIsSearching(false);
      return;
    }

    const q = filters.search.trim().toLowerCase();
    const res = entries.filter((entry) => {
      if (filters.mood !== null && entry.mood !== filters.mood) return false;
      if (filters.startDate && entry.entry_date < filters.startDate) return false;
      if (filters.endDate && entry.entry_date > filters.endDate) return false;
      if (filters.tags.length > 0) {
        const entryTags = (entry.tags || []).map((t) => t.toLowerCase());
        const hasAllTags = filters.tags.every((t) => entryTags.includes(t.toLowerCase()));
        if (!hasAllTags) return false;
      }
      if (q) {
        const inTitle = (entry.title || '').toLowerCase().includes(q);
        const inBody = (entry.body || '').toLowerCase().includes(q);
        const inNotes = (entry.notes || '').toLowerCase().includes(q);
        const inMood = (entry.mood || '').toLowerCase().includes(q);
        const inTags = (entry.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!inTitle && !inBody && !inNotes && !inMood && !inTags) return false;
      }
      return true;
    });

    setFilteredEntries(res);
    setIsSearching(false);
  }, [filters, entries, hasActiveFilters]);

  const clearAllFilters = () => {
    setFilters({
      search: '',
      tags: [],
      mood: null,
      startDate: '',
      endDate: '',
    });
  };

  const removeTagFilter = (tag: string) => {
    setFilters((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t !== tag),
    }));
  };

  const renderActiveFilterChips = () => {
    if (!hasActiveFilters) return null;

    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
        {filters.search.trim() ? (
          <Chip
            label={`"${filters.search.trim()}"  ×`}
            selected
            onPress={() => setFilters((prev) => ({ ...prev, search: '' }))}
          />
        ) : null}

        {filters.mood ? (
          <Chip
            label={`${MOOD_LABELS[filters.mood]}  ×`}
            dotColor={colors.mood[filters.mood]}
            selected
            onPress={() => setFilters((prev) => ({ ...prev, mood: null }))}
          />
        ) : null}

        {filters.tags.map((tag) => (
          <Chip
            key={tag}
            label={`#${tag}  ×`}
            selected
            onPress={() => removeTagFilter(tag)}
          />
        ))}

        {filters.startDate ? (
          <Chip
            label={`From: ${filters.startDate}  ×`}
            selected
            onPress={() => setFilters((prev) => ({ ...prev, startDate: '' }))}
          />
        ) : null}

        {filters.endDate ? (
          <Chip
            label={`To: ${filters.endDate}  ×`}
            selected
            onPress={() => setFilters((prev) => ({ ...prev, endDate: '' }))}
          />
        ) : null}

        <PressableScale onPress={clearAllFilters} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4 }}>
          <AppText variant="caption" tone="accent" style={{ fontWeight: '600' }}>
            Clear all
          </AppText>
        </PressableScale>
      </View>
    );
  };

  const renderHeader = () => (
    <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText variant="display" accessibilityRole="header">
          Journal
        </AppText>
        <View style={{ width: 170 }}>
          <SegmentedControl
            options={JOURNAL_VIEWS}
            value={activeTab}
            onChange={(val) => setActiveTab(val as 'list' | 'calendar')}
          />
        </View>
      </View>

      {/* Search Bar + Filter Button */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            minHeight: 48,
            borderRadius: radius.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Ionicons name="search" size={18} color={colors.inkFaint} />
          <TextInput
            value={filters.search}
            onChangeText={(txt) => setFilters((prev) => ({ ...prev, search: txt }))}
            placeholder="Search entries..."
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Search entries"
            returnKeyType="search"
            style={{ flex: 1, color: colors.ink, fontSize: 16, paddingVertical: spacing.md }}
          />
          {filters.search.length > 0 && (
            <PressableScale onPress={() => setFilters((prev) => ({ ...prev, search: '' }))}>
              <Ionicons name="close-circle" size={18} color={colors.inkFaint} />
            </PressableScale>
          )}
        </View>

        {/* Filter Sheet Trigger */}
        <PressableScale
          onPress={() => setFilterModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Filter entries"
          style={{
            width: 48,
            height: 48,
            borderRadius: radius.pill,
            backgroundColor: hasActiveFilters ? colors.accentSoft : colors.surface,
            borderWidth: 1,
            borderColor: hasActiveFilters ? colors.accent : colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={hasActiveFilters ? colors.accent : colors.ink}
          />
        </PressableScale>
      </View>

      {/* Active filter chips */}
      {renderActiveFilterChips()}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen scroll={false}>
        {renderHeader()}

        {activeTab === 'calendar' ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            <CalendarView entries={filteredEntries} />
          </ScrollView>
        ) : (
          <>
            {isLoading || isSearching ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={colors.accent} />
              </View>
            ) : error ? (
              <EmptyState
                icon="alert-circle-outline"
                title="Failed to load entries"
                body={error.message}
                actionLabel="Try again"
                onAction={refresh}
              />
            ) : filteredEntries.length === 0 ? (
              hasActiveFilters ? (
                <EmptyState
                  icon="search-outline"
                  title="No matches"
                  body="No entries match your search and filter criteria."
                  actionLabel="Clear filters"
                  onAction={clearAllFilters}
                />
              ) : (
                <EmptyState
                  icon="book-outline"
                  title="No entries yet"
                  body="Your entries are stored only on this device. Write your first one whenever you are ready."
                  actionLabel="New entry"
                  onAction={() => router.push('/entry/new')}
                />
              )
            ) : (
              <FlatList
                data={filteredEntries.filter((item) => Boolean(item && item.id))}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ gap: spacing.md, paddingBottom: 100 }}
                renderItem={({ item }) => (
                  <EntryCard
                    title={item.title || 'Untitled'}
                    excerpt={item.body}
                    dateLabel={item.entry_date}
                    mood={item.mood}
                    tags={item.tags}
                    onPress={() => router.push(`/entry/${item.id}`)}
                  />
                )}
              />
            )}
          </>
        )}
      </Screen>

      {/* Floating Add Entry Button */}
      <PressableScale
        onPress={() => router.push('/entry/new')}
        accessibilityRole="button"
        accessibilityLabel="New entry"
        style={{
          position: 'absolute',
          right: spacing.xl,
          bottom: spacing.xl,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          elevation: 4,
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
        }}
      >
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </PressableScale>

      {/* Filter Bottom Sheet */}
      <FilterSheet
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        availableTags={tags}
        filters={filters}
        onApply={(updated) => setFilters(updated)}
      />
    </View>
  );
}
