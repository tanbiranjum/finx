import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { DeleteLink, Hint, Label, MoneyField, Page } from '@/components/ui/kit'
import { Select } from '@/components/ui/select'
import { setCategoryBudget, setSetting } from '@/db/repo'
import { useCategories } from '@/hooks/use-categories'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useSetting } from '@/hooks/use-setting'
import { BUDGET_KEY, CATEGORY_BUDGETS_KEY, parseBudgets } from '@/lib/budget'
import { parseMoney } from '@/lib/format'
import { ensureNotificationPermission } from '@/lib/notifications'
import { updateBalanceWidget } from '@/widgets/update'

/** The budget for the whole month, or with `category` the limit of one category (`new` lets the person pick it). */
export default function BudgetForm() {
  const params = useLocalSearchParams<{ category?: string }>()
  const monthly = useSetting(BUDGET_KEY)
  const limits = useSetting(CATEGORY_BUDGETS_KEY)
  // Wait for the saved values, so the field can start with them.
  if (monthly === undefined || limits === undefined) return null
  return <Form editing={params.category} monthly={Number(monthly ?? 0)} limits={parseBudgets(limits)} />
}

function Form({ editing, monthly, limits }: { editing?: string; monthly: number; limits: Record<string, number> }) {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const categories = useCategories()
  const adding = editing === 'new'
  const free = categories.expense.filter((c) => !limits[c.key])
  const [picked, setPicked] = useState(adding ? (free.find((c) => c.key === 'groceries') ?? free[0])?.key : editing)
  const saved = editing ? (limits[editing] ?? 0) : monthly
  const [text, setText] = useState(saved ? f.digits(saved / 100) : '')
  const minor = parseMoney(text)

  const store = async (amount: number) => {
    if (picked) {
      await setCategoryBudget(picked, amount)
      if (amount) await ensureNotificationPermission().catch(() => false)
    } else {
      await setSetting(BUDGET_KEY, String(amount))
      updateBalanceWidget().catch(() => {})
    }
    router.back()
  }

  return (
    <Page
      title={!editing ? t.budget.monthly : adding ? t.budget.addCategory : categories.label(editing)}
      action={{ label: t.common.save, onPress: () => store(minor), disabled: minor === 0 || (adding && !picked) }}>
      {adding ? (
        <View>
          <Label>{t.common.category}</Label>
          <Select title={t.common.category} options={free} value={picked ?? ''} onChange={setPicked} />
        </View>
      ) : null}
      <MoneyField
        label={editing ? t.budget.limit : t.budget.monthly}
        value={text}
        onChangeText={setText}
        autoFocus={!saved}
      />
      <Hint>{editing ? t.budget.categoryHint : t.budget.intro}</Hint>
      {saved ? <DeleteLink label={editing ? t.budget.remove : t.budget.stop} onPress={() => store(0)} /> : null}
    </Page>
  )
}
