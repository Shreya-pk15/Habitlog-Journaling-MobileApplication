// src/components/ui/TimePickerModal.tsx
import React, { useRef, useState } from 'react';
import {
  Modal,
  View,
  FlatList,
  Pressable,
  TouchableWithoutFeedback,
} from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';
import { radius, spacing } from '../../theme/tokens';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const ITEM_HEIGHT = 48;

interface Props {
  visible: boolean;
  hour: number;
  minute: number;
  onConfirm: (hour: number, minute: number) => void;
  onCancel: () => void;
}

export function TimePickerModal({ visible, hour, minute, onConfirm, onCancel }: Props) {
  const { colors } = useTheme();
  const [selHour, setSelHour] = useState(hour);
  const [selMinute, setSelMinute] = useState(minute);

  const hourRef = useRef<FlatList>(null);
  const minuteRef = useRef<FlatList>(null);

  // Snap to closest 5-minute mark
  const snapMinute = (m: number) => MINUTES.reduce((prev, cur) =>
    Math.abs(cur - m) < Math.abs(prev - m) ? cur : prev
  );

  return (
    <Modal visible={visible} transparent animationType="fade">
      <TouchableWithoutFeedback onPress={onCancel}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' }}>
          <TouchableWithoutFeedback>
            <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, width: 280, gap: spacing.lg }}>
              <AppText variant="heading" style={{ textAlign: 'center' }}>Set reminder time</AppText>

              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.xl }}>
                {/* Hours */}
                <View style={{ alignItems: 'center', gap: spacing.xs }}>
                  <AppText variant="caption" tone="muted">Hour</AppText>
                  <FlatList
                    ref={hourRef}
                    data={HOURS}
                    keyExtractor={(item) => item.toString()}
                    style={{ height: ITEM_HEIGHT * 3, width: 60 }}
                    showsVerticalScrollIndicator={false}
                    snapToInterval={ITEM_HEIGHT}
                    decelerationRate="fast"
                    getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })}
                    initialScrollIndex={hour}
                    onMomentumScrollEnd={(e) => {
                      const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT);
                      setSelHour(HOURS[Math.max(0, Math.min(idx, HOURS.length - 1))] ?? 0);
                    }}
                    renderItem={({ item }) => (
                      <View style={{ height: ITEM_HEIGHT, justifyContent: 'center', alignItems: 'center' }}>
                        <AppText variant="body" style={{ color: item === selHour ? colors.accent : colors.inkMuted, fontWeight: item === selHour ? '700' : '400' }}>
                          {item.toString().padStart(2, '0')}
                        </AppText>
                      </View>
                    )}
                  />
                </View>

                <AppText variant="heading" style={{ alignSelf: 'center', paddingBottom: 8 }}>:</AppText>

                {/* Minutes */}
                <View style={{ alignItems: 'center', gap: spacing.xs }}>
                  <AppText variant="caption" tone="muted">Min</AppText>
                  <FlatList
                    ref={minuteRef}
                    data={MINUTES}
                    keyExtractor={(item) => item.toString()}
                    style={{ height: ITEM_HEIGHT * 3, width: 60 }}
                    showsVerticalScrollIndicator={false}
                    snapToInterval={ITEM_HEIGHT}
                    decelerationRate="fast"
                    getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })}
                    initialScrollIndex={MINUTES.indexOf(snapMinute(minute))}
                    onMomentumScrollEnd={(e) => {
                      const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT);
                      setSelMinute(MINUTES[Math.max(0, Math.min(idx, MINUTES.length - 1))] ?? 0);
                    }}
                    renderItem={({ item }) => (
                      <View style={{ height: ITEM_HEIGHT, justifyContent: 'center', alignItems: 'center' }}>
                        <AppText variant="body" style={{ color: item === selMinute ? colors.accent : colors.inkMuted, fontWeight: item === selMinute ? '700' : '400' }}>
                          {item.toString().padStart(2, '0')}
                        </AppText>
                      </View>
                    )}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Button label="Cancel" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
                <Button label="Set" variant="primary" onPress={() => onConfirm(selHour, selMinute)} style={{ flex: 1 }} />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
