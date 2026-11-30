import React from 'react';
import { Text, type TextProps } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { typography, type TypographyVariant } from '../../theme/tokens';

export type TextTone = 'default' | 'muted' | 'faint' | 'accent' | 'danger' | 'onAccent';

interface Props extends TextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

export function AppText({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors } = useTheme();
  const color = {
    default: colors.ink,
    muted: colors.inkMuted,
    faint: colors.inkFaint,
    accent: colors.accent,
    danger: colors.danger,
    onAccent: colors.onAccent,
  }[tone];
  return <Text {...rest} style={[typography[variant], { color }, style]} />;
}
