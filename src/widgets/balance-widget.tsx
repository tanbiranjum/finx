// react-native-android-widget needs raw function components; opt this file out
// of the React Compiler (the app's reactCompiler experiment is on).
'use no memo'

import { FlexWidget, IconWidget, TextWidget } from 'react-native-android-widget'

import { Colors } from '@/constants/theme'
import { strings } from '@/i18n'
import { formatMoney, hiddenMoney } from '@/lib/format'
import type { Preferences } from '@/lib/preferences'

// Font files bundled through the widget plugin's `fonts` in app.json.
const ICON_FONT = 'MaterialCommunityIcons'
const TEXT_FONT = 'HindSiliguri-Medium'
const BOLD_FONT = 'HindSiliguri-Bold'
const ARROW_IN = String.fromCodePoint(0xf0042) // arrow-bottom-left
const PLUS = String.fromCodePoint(0xf0415)
const ARROW_OUT = String.fromCodePoint(0xf005c) // arrow-top-right

export type BalanceWidgetData = {
  total: number
  safe: number | null // shown instead of the total when the user chose it
  income: number
  spend: number
  prefs: Preferences
}

type Palette = { hero: `#${string}`; heroText: `#${string}`; heroAccent: `#${string}` }

/** A circular badge with a MaterialCommunityIcons arrow, mirroring the app card. */
function StatIcon({ icon, colors }: { icon: string; colors: Palette }) {
  'use no memo'
  return (
    <FlexWidget
      style={{
        height: 34,
        width: 34,
        borderRadius: 17,
        backgroundColor: colors.heroText,
        justifyContent: 'center',
        alignItems: 'center',
      }}>
      <IconWidget icon={icon} font={ICON_FONT} size={18} style={{ color: colors.hero }} />
    </FlexWidget>
  )
}

function Stat({ icon, label, value, colors }: { icon: string; label: string; value: string; colors: Palette }) {
  'use no memo'
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
      <StatIcon icon={icon} colors={colors} />
      <FlexWidget style={{ flexDirection: 'column', marginLeft: 8, flex: 1 }}>
        <TextWidget text={label} style={{ fontSize: 12, fontFamily: TEXT_FONT, color: colors.heroAccent }} />
        <TextWidget
          text={value}
          maxLines={1}
          style={{ fontSize: 14, fontFamily: BOLD_FONT, fontWeight: '700', color: colors.heroText }}
        />
      </FlexWidget>
    </FlexWidget>
  )
}

/** Home-screen widget mirroring the dashboard's "Total balance" card. */
function BalanceWidget({ total, safe, income, spend, prefs, mode }: BalanceWidgetData & { mode: 'light' | 'dark' }) {
  'use no memo'
  const colors: Palette = Colors[prefs.look][mode]
  const t = strings(prefs.lang)
  const money = (minor: number) =>
    prefs.hideAmounts ? hiddenMoney(prefs.currency) : formatMoney(minor, prefs.currency, prefs.lang)
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'center',
        backgroundColor: colors.hero,
        borderRadius: 24,
        padding: 16,
      }}>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center' }}>
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget
            text={safe === null ? t.home.totalBalance : safe < 0 ? t.budget.over : t.budget.safe}
            style={{ fontSize: 13, fontFamily: TEXT_FONT, color: colors.heroAccent }}
          />
          <TextWidget
            text={money(safe === null ? total : Math.abs(safe))}
            maxLines={1}
            style={{ fontSize: 28, fontFamily: BOLD_FONT, fontWeight: '700', color: colors.heroText }}
          />
        </FlexWidget>
        {/* This app's own link: another FinX on the phone also opens finx:// */}
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{
            uri: `com.tanbiranjum.finx:///modals/${prefs.simple ? 'amma-entry?type=expense' : 'transaction-form'}`,
          }}
          accessibilityLabel={t.widget.addLabel}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: 48,
            paddingHorizontal: 14,
            borderRadius: 24,
            backgroundColor: colors.heroText,
          }}>
          <IconWidget icon={PLUS} font={ICON_FONT} size={20} style={{ color: colors.hero }} />
          <TextWidget
            text={t.widget.add}
            style={{ fontSize: 14, fontFamily: BOLD_FONT, fontWeight: '700', color: colors.hero, marginLeft: 4 }}
          />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', marginTop: 8 }}>
        <Stat icon={ARROW_IN} label={t.common.income} value={money(income)} colors={colors} />
        <Stat icon={ARROW_OUT} label={t.common.spent} value={money(spend)} colors={colors} />
      </FlexWidget>
    </FlexWidget>
  )
}

/** The widget in the user's mode. On Automatic, Android gets both and picks one itself. */
export function renderBalanceWidget(data: BalanceWidgetData) {
  const { mode } = data.prefs
  if (mode !== 'auto') return <BalanceWidget {...data} mode={mode} />
  return { light: <BalanceWidget {...data} mode="light" />, dark: <BalanceWidget {...data} mode="dark" /> }
}
