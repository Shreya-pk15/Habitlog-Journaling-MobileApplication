import React, { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { radius, spacing } from '../../theme/tokens';

interface Props {
  children: ReactNode;
  tone?: 'default' | 'accent';
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, tone = 'default', style }: Props) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: tone === 'accent' ? colors.accentSoft : colors.surface,
          borderColor: tone === 'accent' ? colors.accentSoft : colors.border,
          borderWidth: 1,
          borderRadius: 24,
          padding: spacing.xl,
          shadowColor: colors.accent,
          shadowOpacity: 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
