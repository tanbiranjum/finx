import { ThemedText } from '@/components/themed-text'
import { useFormat } from '@/hooks/use-preferences'
import { useToday } from '@/hooks/use-today'
import { dueLabel } from '@/lib/khata'

export function DueText({ dueDate }: { dueDate: number }) {
  const f = useFormat()
  const due = dueLabel(dueDate, useToday(), f.lang)
  return (
    <ThemedText type="small" themeColor={due.late ? 'expense' : 'textSecondary'}>
      {due.text}
    </ThemedText>
  )
}
