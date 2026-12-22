/**
 * The form of each tool record. Labels are in `t.forms[kind]`, under the same keys.
 * A `member` field offers the names in the parent record's `members`.
 */
export type FieldSpec = {
  /** `amount` and `date` go to their own columns, everything else to `data`. */
  key: string
  type: 'text' | 'money' | 'number' | 'decimal' | 'date' | 'month' | 'choice' | 'wallet' | 'member' | 'photo'
  optional?: boolean
  /** For `choice`: the values. Their labels are in `t.forms.options`. */
  options?: string[]
}

export type FormSpec = {
  fields: FieldSpec[]
  /** The record has its own page, where its form is opened from. */
  page?: boolean
  /** The amount is the sum of these money fields. */
  sum?: string[]
  /** At least one of these must be filled in. */
  oneOf?: string[]
  /** Values taken from the parent when a row is made, so changing the parent later does not change old rows. */
  copy?: Record<string, string>
  /** With a `wallet` field: the entry it adds. The category can depend on a choice. */
  entry?: { type: 'income' | 'expense'; category: string; categoryBy?: { key: string; map: Record<string, string> } }
}

const date: FieldSpec = { key: 'date', type: 'date' }
const amount: FieldSpec = { key: 'amount', type: 'money' }
const wallet: FieldSpec = { key: 'wallet', type: 'wallet' }
const name: FieldSpec = { key: 'name', type: 'text' }

export const RECORD_FORMS = {
  samity: {
    page: true,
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
  mess: { page: true, fields: [name, { key: 'members', type: 'text' }] },
  mess_cost: {
    fields: [
      amount,
      { key: 'member', type: 'member' },
      { key: 'split', type: 'choice', options: ['meals', 'equal'] },
      { key: 'what', type: 'text', optional: true },
      date,
    ],
  },
  jar: { page: true, fields: [name, amount] },
  jar_in: { fields: [amount, date, wallet], entry: { type: 'expense', category: 'savings' } },
  jar_out: { fields: [amount, date, wallet], entry: { type: 'income', category: 'other' } },
  eid: {
    page: true,
    fields: [
      name,
      date,
      { key: 'gifts', type: 'money', optional: true },
      { key: 'clothes', type: 'money', optional: true },
      { key: 'travel', type: 'money', optional: true },
      { key: 'food', type: 'money', optional: true },
      { key: 'more', type: 'money', optional: true },
    ],
    oneOf: ['gifts', 'clothes', 'travel', 'food', 'more'],
  },
  eid_spend: {
    fields: [
      amount,
      { key: 'part', type: 'choice', options: ['gifts', 'clothes', 'travel', 'food', 'more'] },
      { key: 'what', type: 'text', optional: true },
      date,
      wallet,
    ],
    entry: {
      type: 'expense',
      category: 'other',
      categoryBy: { key: 'part', map: { gifts: 'shopping', clothes: 'clothing', travel: 'travel', food: 'food' } },
    },
  },
  cow: { page: true, fields: [name, date] },
  cow_share: {
    fields: [name, { key: 'shares', type: 'number' }, { key: 'paid', type: 'money', optional: true }],
  },
  cow_cost: {
    fields: [amount, { key: 'what', type: 'choice', options: ['cow', 'feed', 'carry', 'butcher', 'more'] }, date],
  },
  bazar: {
    fields: [
      name,
      { key: 'qty', type: 'decimal', optional: true },
      { key: 'unit', type: 'choice', options: ['kg', 'piece', 'litre', 'hali', 'dozen'] },
      { ...amount, optional: true },
    ],
  },
  price: {
    fields: [
      name,
      { key: 'qty', type: 'decimal' },
      { key: 'unit', type: 'choice', options: ['kg', 'piece', 'litre', 'hali', 'dozen'] },
      amount,
      date,
    ],
  },
  warranty: {
    fields: [
      name,
      date,
      { key: 'months', type: 'number' },
      { key: 'photo', type: 'photo', optional: true },
      { key: 'shop', type: 'text', optional: true },
    ],
  },
  gold: {
    fields: [
      name,
      { key: 'bhori', type: 'decimal', optional: true },
      { key: 'ana', type: 'decimal', optional: true },
      { key: 'karat', type: 'choice', options: ['k22', 'k21', 'k18', 'old'] },
    ],
    oneOf: ['bhori', 'ana'],
  },
  rent: {
    page: true,
    fields: [
      name,
      { key: 'tenant', type: 'text', optional: true },
      amount,
      { key: 'gas', type: 'money', optional: true },
      { key: 'water', type: 'money', optional: true },
      { key: 'power', type: 'money', optional: true },
    ],
  },
  rent_paid: {
    page: true,
    fields: [
      { key: 'month', type: 'month' },
      { key: 'rent', type: 'money', optional: true },
      { key: 'gas', type: 'money', optional: true },
      { key: 'water', type: 'money', optional: true },
      { key: 'power', type: 'money', optional: true },
      { key: 'more', type: 'money', optional: true },
      date,
      wallet,
    ],
    copy: { flat: 'name', tenant: 'tenant' },
    sum: ['rent', 'gas', 'water', 'power', 'more'],
    entry: { type: 'income', category: 'rental' },
  },
} satisfies Record<string, FormSpec>

export type FormKind = keyof typeof RECORD_FORMS
