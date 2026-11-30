import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';
import { MOODS, Mood } from '../../types';
import { MOOD_LABELS } from '../../constants/moods';

export interface FilterState {
  search: string;
  tags: string[];
  mood: Mood | null;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
}

interface FilterSheetProps {
  visible: boolean;
  onClose: () => void;
  availableTags: readonly string[];
  filters: FilterState;
  onApply: (newFilters: FilterState) => void;
}

export function FilterSheet({
  visible,
  onClose,
  availableTags,
  filters,
  onApply,
}: FilterSheetProps) {
  const { colors } = useTheme();

  const [search, setSearch] = useState(filters.search);
  const [selectedTags, setSelectedTags] = useState<string[]>(filters.tags);
  const [selectedMood, setSelectedMood] = useState<Mood | null>(filters.mood);
  const [startDate, setStartDate] = useState(filters.startDate);
  const [endDate, setEndDate] = useState(filters.endDate);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleReset = () => {
    setSearch('');
    setSelectedTags([]);
    setSelectedMood(null);
    setStartDate('');
    setEndDate('');
  };

  const handleApply = () => {
    onApply({
      search,
      tags: selectedTags,
      mood: selectedMood,
      startDate: startDate.trim(),
      endDate: endDate.trim(),
    });
    onClose();
  };

  const inputStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    color: colors.ink,
    fontSize: 15,
  } as const;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: 'rgba(0,0,0,0.45)',
        }}
      >
        <View
          style={{
            backgroundColor: colors.bg,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            maxHeight: '85%',
            padding: spacing.xl,
            gap: spacing.lg,
          }}
        >
          {/* Header */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AppText variant="title">Filters & Search</AppText>
            <Pressable onPress={onClose} style={{ padding: spacing.xs }}>
              <Ionicons name="close" size={24} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
            {/* Search Query */}
            <View style={{ gap: spacing.xs }}>
              <AppText variant="heading">Text Search</AppText>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search words in title, body, or tags"
                placeholderTextColor={colors.inkFaint}
                style={inputStyle}
              />
            </View>

            {/* Mood Filter */}
            <View style={{ gap: spacing.xs }}>
              <AppText variant="heading">Mood</AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {MOODS.map((m) => (
                  <Chip
                    key={m}
                    label={MOOD_LABELS[m]}
                    dotColor={colors.mood[m]}
                    selected={selectedMood === m}
                    onPress={() => setSelectedMood(selectedMood === m ? null : m)}
                  />
                ))}
              </View>
            </View>

            {/* Tags Multi-select */}
            <View style={{ gap: spacing.xs }}>
              <AppText variant="heading">Tags ({selectedTags.length} selected)</AppText>
              {availableTags.length === 0 ? (
                <AppText variant="caption" tone="faint">
                  No tags created yet.
                </AppText>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {availableTags.map((tag) => {
                    const isSelected = selectedTags.includes(tag);
                    return (
                      <Chip
                        key={tag}
                        label={`#${tag}`}
                        selected={isSelected}
                        onPress={() => toggleTag(tag)}
                      />
                    );
                  })}
                </View>
              )}
            </View>

            {/* Date Range */}
            <View style={{ gap: spacing.xs }}>
              <AppText variant="heading">Date Range (YYYY-MM-DD)</AppText>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <AppText variant="caption" tone="muted">From</AppText>
                  <TextInput
                    value={startDate}
                    onChangeText={setStartDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.inkFaint}
                    maxLength={10}
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <AppText variant="caption" tone="muted">To</AppText>
                  <TextInput
                    value={endDate}
                    onChangeText={setEndDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.inkFaint}
                    maxLength={10}
                    style={inputStyle}
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Action buttons */}
          <View style={{ flexDirection: 'row', gap: spacing.md, paddingTop: spacing.sm }}>
            <Button
              label="Reset"
              variant="ghost"
              onPress={handleReset}
              style={{ flex: 1 }}
            />
            <Button
              label="Apply Filters"
              onPress={handleApply}
              style={{ flex: 2 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
