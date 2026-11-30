import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import type { IconName } from '../../components/ui/Button';

type TabIcon = { on: IconName; off: IconName };

const ICONS: Record<string, TabIcon> = {
  index: { on: 'home', off: 'home-outline' },
  calm: { on: 'leaf', off: 'leaf-outline' },
  journal: { on: 'book', off: 'book-outline' },
  insights: { on: 'stats-chart', off: 'stats-chart-outline' },
  ask: { on: 'chatbubbles', off: 'chatbubbles-outline' },
  settings: { on: 'settings', off: 'settings-outline' },
};

export default function TabLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkFaint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          height: 62 + insets.bottom,
          paddingTop: 8,
          shadowColor: colors.accent,
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: -4 },
          elevation: 6,
        },
        tabBarIcon: ({ focused }) => (
          <Ionicons
            name={focused ? ICONS[route.name].on : ICONS[route.name].off}
            size={22}
            color={focused ? colors.accent : colors.inkFaint}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="calm" options={{ title: 'Calm' }} />
      <Tabs.Screen name="journal" options={{ title: 'Journal' }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights' }} />
      <Tabs.Screen name="ask" options={{ title: 'Ask' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
