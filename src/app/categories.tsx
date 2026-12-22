import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useRouter } from 'expo-router'
import { useState } from 'react'

import { Card, Chips, Label, Page, Row } from '@/components/ui/kit'
import { useCategories } from '@/hooks/use-categories'
import { useT } from '@/hooks/use-preferences'
import { useTheme } from '@/hooks/use-theme'

type Type = 'expense' | 'income'

export default function CategoriesScreen() {
  const theme = useTheme()
  const t = useT()
  const router = useRouter()
  const categories = useCategories()
  const [type, setType] = useState<Type>('expense')
  const own = categories[type].filter((c) => c.customId)

  return (
    <Page
      title={t.category.title}
      action={{ label: t.category.add, onPress: () => router.push(`/modals/category-form?type=${type}`) }}>
      <Chips
        options={[
          { value: 'expense' as Type, label: t.common.expense },
          { value: 'income' as Type, label: t.common.income },
        ]}
        value={type}
        onChange={setType}
      />
      <Label>{own.length ? t.category.yours : t.category.none}</Label>
      {own.length ? (
        <Card>
          {own.map((c) => (
            <Row
              key={c.key}
              icon={c.icon}
              title={c.label}
              onPress={() => router.push(`/modals/category-form?id=${c.customId}`)}
              right={<MaterialCommunityIcons name="chevron-right" size={22} color={theme.textSecondary} />}
            />
          ))}
        </Card>
      ) : null}
      <Label>{t.category.builtIn}</Label>
      <Card>
        {categories[type]
          .filter((c) => !c.customId)
          .map((c) => (
            <Row key={c.key} icon={c.icon} title={c.label} />
          ))}
      </Card>
    </Page>
  )
}
