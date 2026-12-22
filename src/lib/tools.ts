import type { WalletIconName } from '@/lib/categories'

/** Settings key: the tools shown on Home, as a comma list. */
export const PINNED_TOOLS_KEY = 'tools'

/** Every tool on the Tools page, in its group. Its name and hint are in `t.tools.items[key]`, its screen is `/tools/<key>`. */
export const TOOLS = [
  { key: 'notes', icon: 'note-edit-outline', group: 'daily' },
  { key: 'bazar', icon: 'basket-check', group: 'daily' },
  { key: 'budget', icon: 'calendar-check', group: 'daily' },
  { key: 'ahead', icon: 'calendar-end', group: 'daily' },
  { key: 'price', icon: 'tag-text-outline', group: 'daily' },
  { key: 'meter', icon: 'flash', group: 'daily' },
  { key: 'story', icon: 'image-multiple', group: 'daily' },
  { key: 'jar', icon: 'pot', group: 'saving' },
  { key: 'samity', icon: 'piggy-bank', group: 'saving' },
  { key: 'gold', icon: 'gold', group: 'saving' },
  { key: 'zakat', icon: 'hand-heart', group: 'saving' },
  { key: 'mess', icon: 'account-group', group: 'people' },
  { key: 'hal', icon: 'book-open-variant', group: 'people' },
  { key: 'gift', icon: 'gift', group: 'people' },
  { key: 'eid', icon: 'star-crescent', group: 'people' },
  { key: 'cow', icon: 'cow', group: 'people' },
  { key: 'rent', icon: 'home-city', group: 'people' },
  { key: 'abroad', icon: 'airplane-landing', group: 'people' },
  { key: 'warranty', icon: 'shield-check', group: 'helpers' },
  { key: 'cash', icon: 'cash-multiple', group: 'helpers' },
  { key: 'words', icon: 'format-text', group: 'helpers' },
  { key: 'teach', icon: 'message-text', group: 'helpers' },
  { key: 'amma', icon: 'human-female', group: 'helpers' },
] as const satisfies { key: string; icon: WalletIconName; group: string }[]

/** These always have a button on Home. */
export const HOME_TOOLS: ToolKey[] = ['bazar', 'budget', 'notes']

export const TOOL_GROUPS = ['daily', 'saving', 'people', 'helpers'] as const

export type ToolKey = (typeof TOOLS)[number]['key']
