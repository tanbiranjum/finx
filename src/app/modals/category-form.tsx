import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useConfirm } from '@/components/confirm-dialog'
import { DeleteLink, Field, IconPicker, Label, Page } from '@/components/ui/kit'
import { createCategory, deleteCategory, updateCategory } from '@/db/repo'
import { useCategories } from '@/hooks/use-categories'
import { useT } from '@/hooks/use-preferences'
import { CATEGORY_ICONS } from '@/lib/categories'

export default function CategoryForm() {
  const t = useT()
  const router = useRouter()
  const confirm = useConfirm()
  const params = useLocalSearchParams<{ id?: string; type?: string }>()
  const categories = useCategories()
  const existing = [...categories.expense, ...categories.income].find((c) => c.customId === Number(params.id))

  const [name, setName] = useState(existing?.label ?? '')
  const [icon, setIcon] = useState(existing?.icon ?? CATEGORY_ICONS[0])

  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const input = { name: name.trim(), icon }
    if (existing?.customId) await updateCategory(existing.customId, input)
    else await createCategory({ ...input, type: params.type === 'income' ? 'income' : 'expense' })
    router.back()
  }

  const remove = async () => {
    if (!existing?.customId) return
    if (!(await confirm({ title: t.category.delete, message: t.category.deleteMessage }))) return
    await deleteCategory(existing.customId)
    router.back()
  }

  return (
    <Page
      title={existing ? t.category.edit : t.category.add}
      action={{ label: t.common.save, onPress: save, disabled: !name.trim() || saving }}>
      <Field
        label={t.common.name}
        value={name}
        onChangeText={setName}
        placeholder={t.category.namePlaceholder}
        maxLength={40}
        autoFocus={!existing}
      />
      <View>
        <Label>{t.wallets.icon}</Label>
        <IconPicker icons={CATEGORY_ICONS} value={icon} onChange={setIcon} />
      </View>
      {existing ? <DeleteLink label={t.category.delete} onPress={remove} /> : null}
    </Page>
  )
}
