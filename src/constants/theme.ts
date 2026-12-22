import '@/global.css'

import { Platform } from 'react-native'

/** Colors of the Home buttons. Each is an icon color; its box is the same color, very light. */
const TINTS = {
  light: {
    red: '#C0304F',
    green: '#08805F',
    blue: '#1C6FC4',
    teal: '#0A7F8C',
    orange: '#B85A0B',
    violet: '#6B4BC9',
    pink: '#B53A8C',
    grey: '#50636B',
    warning: '#8A5A00',
  },
  dark: {
    red: '#FF92A9',
    green: '#7FE0C0',
    blue: '#8CCBFF',
    teal: '#7ADDE8',
    orange: '#FFB877',
    violet: '#C3B0FF',
    pink: '#FFA3DC',
    grey: '#B9C9CF',
    warning: '#FFD27A',
  },
} as const

/** Two looks, each in light and dark. Text pairs are at least 4.5:1 (see theme.test.js). */
export const Colors = {
  // Morning dew
  dew: {
    light: {
      ...TINTS.light,
      text: '#073B30',
      background: '#FFFFFF',
      backgroundElement: '#E9F8F2',
      backgroundSelected: '#CFEFE3',
      textSecondary: '#416960',
      accent: '#08745A',
      accentSoft: 'rgba(8,116,90,0.14)',
      accentText: '#FFFFFF',
      onAccent: '#FFFFFF',
      hero: '#0A5341',
      heroText: '#FFFFFF',
      heroAccent: '#CFEFE3',
      income: '#08745A',
      expense: '#B83253',
      positive: '#08745A',
      negative: '#B83253',
      border: '#CBE5DC',
    },
    dark: {
      ...TINTS.dark,
      text: '#EAF8F3',
      background: '#071A16',
      backgroundElement: '#10291F',
      backgroundSelected: '#1B3D32',
      textSecondary: '#A3C4BA',
      accent: '#7FE0C0',
      accentSoft: 'rgba(127,224,192,0.14)',
      accentText: '#062A21',
      onAccent: '#062A21',
      hero: '#134536',
      heroText: '#EAF8F3',
      heroAccent: '#9BE8CD',
      income: '#7FE0C0',
      expense: '#FF92A9',
      positive: '#7FE0C0',
      negative: '#FF92A9',
      border: '#24473B',
    },
  },
  // Autumn sky
  sky: {
    light: {
      ...TINTS.light,
      text: '#0C2F4E',
      background: '#FFFFFF',
      backgroundElement: '#E8F4FE',
      backgroundSelected: '#CDE6FB',
      textSecondary: '#476479',
      accent: '#1262AB',
      accentSoft: 'rgba(18,98,171,0.14)',
      accentText: '#FFFFFF',
      onAccent: '#FFFFFF',
      hero: '#11548F',
      heroText: '#FFFFFF',
      heroAccent: '#CDE6FB',
      income: '#0B7259',
      expense: '#AD3520',
      positive: '#0B7259',
      negative: '#AD3520',
      border: '#CDE0EE',
    },
    dark: {
      ...TINTS.dark,
      text: '#EAF4FC',
      background: '#08151F',
      backgroundElement: '#102433',
      backgroundSelected: '#1B384D',
      textSecondary: '#A5BFD1',
      accent: '#8CCBFF',
      accentSoft: 'rgba(140,203,255,0.14)',
      accentText: '#062138',
      onAccent: '#062138',
      hero: '#143F61',
      heroText: '#EAF4FC',
      heroAccent: '#A8DAFF',
      income: '#7FE0C0',
      expense: '#FF9C86',
      positive: '#7FE0C0',
      negative: '#FF9C86',
      border: '#25455B',
    },
  },
} as const

export type Look = keyof typeof Colors
export type Theme = (typeof Colors)[Look]['light' | 'dark']
export type Tint = Exclude<keyof typeof TINTS.light, 'warning'>
export type ThemeColor = keyof Theme

/** Bundled font with Latin and Bangla letters (assets/fonts, linked in app.json). */
export const FONT = 'Hind Siliguri'

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
})

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0
export const MaxContentWidth = 800
