import '@/global.css'

import { Platform } from 'react-native'

/** Two looks, each in light and dark. Text pairs are at least 4.5:1 (see theme.test.js). */
export const Colors = {
  // Morning dew
  dew: {
    light: {
      text: '#073B30',
      background: '#FFFFFF',
      backgroundElement: '#E9F8F2',
      backgroundSelected: '#CFEFE3',
      textSecondary: '#416960',
      accent: '#08745A',
      accentSoft: 'rgba(8,116,90,0.14)',
      accentText: '#FFFFFF',
      onAccent: '#FFFFFF',
      hero: '#A5EAD2',
      heroText: '#073B30',
      heroAccent: '#08604B',
      income: '#08745A',
      expense: '#B83253',
      positive: '#08745A',
      negative: '#B83253',
      border: '#CBE5DC',
    },
    dark: {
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
      text: '#0C2F4E',
      background: '#FFFFFF',
      backgroundElement: '#E8F4FE',
      backgroundSelected: '#CDE6FB',
      textSecondary: '#476479',
      accent: '#1262AB',
      accentSoft: 'rgba(18,98,171,0.14)',
      accentText: '#FFFFFF',
      onAccent: '#FFFFFF',
      hero: '#A8DAFF',
      heroText: '#0C2F4E',
      heroAccent: '#0E4F8B',
      income: '#0B7259',
      expense: '#AD3520',
      positive: '#0B7259',
      negative: '#AD3520',
      border: '#CDE0EE',
    },
    dark: {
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
