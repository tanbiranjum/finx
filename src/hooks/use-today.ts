import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

import { dayStart } from '@/lib/date-range'

/** Midnight of today. Follows the date when the app comes back after midnight. */
export function useToday(): number {
  const [today, setToday] = useState(() => dayStart(Date.now()))
  useEffect(() => {
    const update = () => setToday(dayStart(Date.now()))
    const timer = setInterval(update, 60_000)
    const sub = AppState.addEventListener('change', update)
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [])
  return today
}
