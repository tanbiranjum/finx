import type { WalletIconName } from '@/lib/categories'

/** Settings key: the tools shown on Home, as a comma list. */
export const PINNED_TOOLS_KEY = 'tools'

/** Every tool on the Tools page. Its name and hint are in `t.tools.items[key]`, its screen is `/tools/<key>`. */
export const TOOLS = [
  { key: 'budget', icon: 'calendar-check' },
  { key: 'ahead', icon: 'calendar-end' },
  { key: 'meter', icon: 'flash' },
  { key: 'samity', icon: 'piggy-bank' },
  { key: 'hal', icon: 'book-open-variant' },
  { key: 'gift', icon: 'gift' },
  { key: 'jar', icon: 'pot' },
  { key: 'story', icon: 'image-multiple' },
  { key: 'mess', icon: 'account-group' },
  { key: 'eid', icon: 'star-crescent' },
  { key: 'cow', icon: 'cow' },
  { key: 'zakat', icon: 'hand-heart' },
  { key: 'cash', icon: 'cash-multiple' },
  { key: 'words', icon: 'format-text' },
  { key: 'teach', icon: 'message-text' },
] as const satisfies { key: string; icon: WalletIconName }[]

export type ToolKey = (typeof TOOLS)[number]['key']
