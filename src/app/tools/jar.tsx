import { useLocalSearchParams, useRouter } from 'expo-router'

import { ClayJar } from '@/components/clay-jar'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card, Hero, Hint, Label, Page, Row } from '@/components/ui/kit'
import { useFormat, useT } from '@/hooks/use-preferences'
import { useRecords } from '@/hooks/use-records'

/** A savings goal drawn as a clay bank. It fills up, and breaks open when the money comes out. */
export default function JarScreen() {
  const t = useT()
  const f = useFormat()
  const router = useRouter()
  const id = Number(useLocalSearchParams<{ id?: string }>().id ?? 0)
  const { rows: jars, ready } = useRecords<{ name: string }>('jar')
  const { rows: puts } = useRecords('jar_in')
  const { rows: takes } = useRecords('jar_out')
  const form = (query: string) => router.push(`/modals/record-form?${query}`)

  const stateOf = (jarId: number, goal: number) => {
    const put = puts.filter((p) => p.parentId === jarId).reduce((s, p) => s + p.amount, 0)
    const saved = put - takes.filter((p) => p.parentId === jarId).reduce((s, p) => s + p.amount, 0)
    return { saved, broken: put >= goal && saved <= 0, full: saved >= goal, percent: Math.floor((saved / goal) * 100) }
  }

  const jar = jars.find((j) => j.id === id)
  if (jar) {
    const { saved, broken, full, percent } = stateOf(jar.id, jar.amount)
    const moves = [...puts.map((p) => ({ ...p, sign: '+' })), ...takes.map((p) => ({ ...p, sign: '−' }))]
      .filter((p) => p.parentId === jar.id)
      .sort((a, b) => b.date - a.date)
    const query = (kind: string, amount = 0) =>
      `kind=${kind}&parentId=${jar.id}&amount=${amount}&note=${encodeURIComponent(jar.data.name)}`
    const progress = t.jar.progress(f.money(saved), f.money(jar.amount), f.digits(Math.max(0, percent)))

    return (
      <Page
        title={jar.data.name}
        onEdit={() => form(`kind=jar&id=${jar.id}`)}
        action={
          full
            ? { label: t.jar.break, onPress: () => form(`${query('jar_out', saved)}&max=${saved}`) }
            : { label: t.jar.put, onPress: () => form(query('jar_in')) }
        }>
        <ClayJar fill={saved / jar.amount} broken={broken} label={broken ? t.jar.broken : progress} />
        <Hero label={broken ? t.jar.broken : full ? t.jar.full : t.jar.saved} value={f.money(saved)} />
        {broken ? null : <Hint>{progress}</Hint>}
        {saved > 0 && !full ? (
          <Button variant="outline" label={t.jar.take} onPress={() => form(`${query('jar_out')}&max=${saved}`)} />
        ) : null}
        {moves.length ? (
          <>
            <Label>{t.jar.moves}</Label>
            <Card>
              {moves.map((m) => (
                <Row
                  key={m.id}
                  title={f.date(m.date)}
                  value={`${m.sign}${f.money(m.amount)}`}
                  onPress={() => form(`kind=${m.kind}&id=${m.id}`)}
                />
              ))}
            </Card>
          </>
        ) : null}
      </Page>
    )
  }

  return (
    <Page
      title={t.tools.items.jar.name}
      action={jars.length ? { label: t.forms.jar.title, onPress: () => form('kind=jar') } : undefined}>
      {jars.length ? (
        <>
          <Card>
            {jars.map((j) => {
              const { saved, broken, percent } = stateOf(j.id, j.amount)
              return (
                <Row
                  key={j.id}
                  icon="piggy-bank"
                  title={j.data.name}
                  subtitle={
                    broken
                      ? t.jar.broken
                      : t.jar.progress(f.money(saved), f.money(j.amount), f.digits(Math.max(0, percent)))
                  }
                  onPress={() => router.push(`/tools/jar?id=${j.id}`)}
                />
              )
            })}
          </Card>
          <Hint>{t.jar.hint}</Hint>
        </>
      ) : ready ? (
        <EmptyState
          icon="piggy-bank"
          title={t.jar.emptyTitle}
          message={t.jar.emptyMessage}
          actionLabel={t.forms.jar.title}
          onAction={() => form('kind=jar')}
        />
      ) : null}
    </Page>
  )
}
