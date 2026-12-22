import { Colors } from '@/constants/theme'
import { useColorScheme } from '@/hooks/use-color-scheme'
import { usePreferences } from '@/hooks/use-preferences'

/** 'light' or 'dark', after applying the user's choice. */
export function useScheme(): 'light' | 'dark' {
  const { mode } = usePreferences()
  const system = useColorScheme()
  if (mode !== 'auto') return mode
  return system === 'dark' ? 'dark' : 'light'
}

export function useTheme() {
  const { look } = usePreferences()
  return Colors[look][useScheme()]
}
