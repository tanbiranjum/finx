import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import type { ComponentProps } from 'react'

import { type Lang, strings } from '@/i18n'

export type WalletIconName = ComponentProps<typeof MaterialCommunityIcons>['name']

export type Category = { key: string; icon: WalletIconName }

export const EXPENSE_CATEGORIES: Category[] = [
  { key: 'food', icon: 'silverware-fork-knife' },
  { key: 'groceries', icon: 'cart' },
  { key: 'transport', icon: 'car' },
  { key: 'gas', icon: 'gas-station' },
  { key: 'shopping', icon: 'shopping' },
  { key: 'clothing', icon: 'tshirt-crew' },
  { key: 'bills', icon: 'file-document' },
  { key: 'rent', icon: 'home-city' },
  { key: 'utilities', icon: 'flash' },
  { key: 'phone', icon: 'cellphone' },
  { key: 'subscriptions', icon: 'autorenew' },
  { key: 'health', icon: 'heart-pulse' },
  { key: 'education', icon: 'school' },
  { key: 'travel', icon: 'airplane' },
  { key: 'fun', icon: 'gamepad-variant' },
  { key: 'family', icon: 'account-group' },
  { key: 'savings', icon: 'piggy-bank' },
  { key: 'fees', icon: 'percent' },
  { key: 'other', icon: 'dots-horizontal-circle' },
]

export const INCOME_CATEGORIES: Category[] = [
  { key: 'salary', icon: 'cash' },
  { key: 'business', icon: 'briefcase' },
  { key: 'freelance', icon: 'laptop' },
  { key: 'bonus', icon: 'cash-plus' },
  { key: 'investment', icon: 'chart-line' },
  { key: 'interest', icon: 'bank' },
  { key: 'remittance', icon: 'airplane-landing' },
  { key: 'rental', icon: 'home-city' },
  { key: 'refund', icon: 'cash-refund' },
  { key: 'gift', icon: 'gift' },
  { key: 'pension', icon: 'account-cash' },
  { key: 'other', icon: 'dots-horizontal-circle' },
]

/** What an entry stores for a category the user made. */
export const categoryKey = (id: number) => `c${id}`

/** Category name in the given language. Unknown keys (from an old backup) show as they are. */
export function categoryLabel(key: string, lang: Lang): string {
  const names: Record<string, string> = strings(lang).categories
  return names[key] ?? key
}

export const CATEGORY_ICONS: WalletIconName[] = [
  'tag',
  'star',
  'tea',
  'food-apple',
  'fish',
  'cow',
  'rickshaw',
  'bus',
  'motorbike',
  'book-open-variant',
  'pencil',
  'baby-carriage',
  'dog',
  'mosque',
  'hands-pray',
  'hand-heart',
  'pill',
  'hospital-building',
  'content-cut',
  'dumbbell',
  'cricket',
  'party-popper',
  'ring',
  'gold',
  'sprout',
  'tools',
  'broom',
  'store',
  'account-tie',
  'percent',
]

export const WALLET_COLORS = [
  '#10B981', // emerald
  '#9FE870', // lime
  '#14B8A6', // teal
  '#3B82F6', // blue
  '#6366F1', // indigo
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#EF4444', // red
  '#F97316', // orange
  '#F59E0B', // amber
]

/** MaterialCommunityIcons (vector) names — wallet-related, cross-platform. */
export const WALLET_ICONS: WalletIconName[] = [
  'wallet',
  'credit-card',
  'bank',
  'cash',
  'cash-multiple',
  'piggy-bank',
  'safe',
  'currency-usd',
  'bitcoin',
  'wallet-travel',
  'hand-coin',
  'chart-line',
]
