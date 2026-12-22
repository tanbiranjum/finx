import { getLinkingURL } from 'expo-linking'
import { Platform } from 'react-native'

/** Something shared to FinX from another app arrives as `finx://expo-sharing`. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // When the app starts slowly, expo-router stops waiting for the link after 0.15 seconds and opens Home.
  // Expo has the link as soon as the activity exists.
  const link = (initial && Platform.OS === 'android' && getLinkingURL()) || path
  // The time makes a second share a new page, even while the first is still open.
  return link.includes('://expo-sharing') ? `/modals/share?at=${Date.now()}` : link
}
