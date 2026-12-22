/** The form of each tool record. Labels are in `t.forms[kind]`, under the same keys. */
export type FieldSpec = {
  /** `amount` and `date` go to their own columns, everything else to `data`. */
  key: string
  type: 'text' | 'money' | 'number' | 'date' | 'choice' | 'wallet'
  optional?: boolean
  /** For `choice`: the values. Their labels are in `t.forms.options`. */
  options?: string[]
}

export type FormSpec = {
  fields: FieldSpec[]
  /** With a `wallet` field: the entry it adds to the chosen wallet. */
  entry?: { type: 'income' | 'expense'; category: string }
}

const date: FieldSpec = { key: 'date', type: 'date' }
const amount: FieldSpec = { key: 'amount', type: 'money' }
const wallet: FieldSpec = { key: 'wallet', type: 'wallet' }
const name: FieldSpec = { key: 'name', type: 'text' }

export const RECORD_FORMS = {
  samity: {
    fields: [name, amount, { key: 'every', type: 'choice', options: ['monthly', 'weekly'] }, date],
  },
  samity_pay: { fields: [amount, date, wallet], entry: { type: 'expense', category: 'savings' } },
  gift: {
    fields: [
      { key: 'way', type: 'choice', options: ['got', 'gave'] },
      name,
      { key: 'occasion', type: 'text' },
      { key: 'what', type: 'text', optional: true },
      { ...amount, optional: true },
      date,
    ],
  },
} satisfies Record<string, FormSpec>

export type FormKind = keyof typeof RECORD_FORMS
