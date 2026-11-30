import { Platform, type TextStyle } from 'react-native';
import type { Mood } from '../types';

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  streak: string;
  danger: string;
  mood: Record<Mood, string>;
}

export const light: Palette = {
  bg: '#FAF8F5',
  surface: '#FFFFFF',
  surfaceAlt: '#F2EFE9',
  border: '#E6E0D6',
  ink: '#24211E',
  inkMuted: '#6E675F',
  inkFaint: '#9E968D',
  accent: '#4E8C6F',
  accentSoft: '#E5F2EB',
  onAccent: '#FFFFFF',
  streak: '#D9822B',
  danger: '#C94A4A',
  mood: {
    happy: '#E0A100',
    calm: '#4E8C6F',
    sad: '#5B82B8',
    anxious: '#8E6BB8',
    stressed: '#D96B43',
    frustrated: '#C24D4D',
    mixed: '#A86B91',
    unclear: '#9E968D',
  },
};

export const dark: Palette = {
  bg: '#141614',
  surface: '#1D201D',
  surfaceAlt: '#262A26',
  border: '#323732',
  ink: '#F2EFE9',
  inkMuted: '#A8A298',
  inkFaint: '#78736A',
  accent: '#74B898',
  accentSoft: '#21362B',
  onAccent: '#141614',
  streak: '#F0A854',
  danger: '#E87A7A',
  mood: {
    happy: '#F2C14B',
    calm: '#74B898',
    sad: '#7FA4E6',
    anxious: '#B592EA',
    stressed: '#F08A62',
    frustrated: '#E27A6E',
    mixed: '#D68BC0',
    unclear: '#78736A',
  },
};

// Soft, rounded Nunito font across the entire app:
// Bold for main headings, Medium for subheadings, Regular for body text.
export const typography = {
  display: { fontFamily: 'Nunito_700Bold', fontSize: 30, lineHeight: 38, letterSpacing: -0.4 },
  title: { fontFamily: 'Nunito_700Bold', fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  heading: { fontFamily: 'Nunito_500Medium', fontSize: 16, lineHeight: 23 },
  body: { fontFamily: 'Nunito_400Regular', fontSize: 16, lineHeight: 24 },
  bodySmall: { fontFamily: 'Nunito_400Regular', fontSize: 14, lineHeight: 21 },
  caption: { fontFamily: 'Nunito_500Medium', fontSize: 12, lineHeight: 17 },
  prompt: { fontFamily: 'Nunito_500Medium', fontSize: 18, lineHeight: 26 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
