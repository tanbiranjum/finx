import type { Tint } from '@/constants/theme'
import { hasMoneyWord } from '@/lib/quick'

/** What a `records` row of kind `note` holds. A quick note has only `text`. */
export type NoteData = {
  /** The words without styling. Always there, so forms, search and older versions can read it. */
  text: string
  title?: string
  /** The styled text, only when it has styling. */
  html?: string
  /** Paths from `resolveReceipt`. */
  photos?: string[]
  color?: Tint
  pinned?: boolean
  /** When the phone reminds about it. */
  remindAt?: number
}

export type NoteLine = { text: string; mark?: 'todo' | 'done' | 'bullet' | 'number'; heading?: boolean }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

const decode = (s: string) =>
  s
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      const code = hex ? Number.parseInt(hex, 16) : Number(dec)
      if (hex || dec) return code <= 0x10ffff ? String.fromCodePoint(code) : ''
      return ENTITIES[name.toLowerCase()] ?? all
    })
    .replace(/\u200B/g, '')

/** The lines of a styled note, for the preview and the plain text. */
export function noteLines(html: string): NoteLine[] {
  const lines: NoteLine[] = []
  let line: NoteLine | null = null
  let list: 'check' | 'bullet' | 'number' | null = null
  for (const [, close, name, attrs = '', text] of html.matchAll(/<(\/?)(\w+)((?:"[^"]*"|[^">])*)>|([^<]+)/g)) {
    const tag = name?.toLowerCase()
    if (text !== undefined) {
      if (line) line.text += decode(text)
      else if (text.trim()) lines.push({ text: decode(text).trim() })
    } else if (tag === 'ul' || tag === 'ol') {
      list = close ? null : tag === 'ol' ? 'number' : attrs.includes('"checkbox"') ? 'check' : 'bullet'
    } else if (tag === 'br') {
      if (!line) lines.push({ text: '' })
      else line.text += ' '
    } else if (tag === 'li' || tag === 'p' || /^h[1-6]$/.test(tag)) {
      if (close) line = null
      else {
        line = { text: '' }
        if (tag === 'li' && list) line.mark = list !== 'check' ? list : /\bchecked\b/.test(attrs) ? 'done' : 'todo'
        if (tag[0] === 'h') line.heading = true
        lines.push(line)
      }
    }
  }
  return lines
}

/** Plain text as the editor wants it. */
export function textToHtml(text: string): string {
  const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const line = (s: string) => (s.trim() ? `<p>${safe(s)}</p>` : '<br>')
  return `<html>${text.split('\n').map(line).join('')}</html>`
}

/** A pasted web picture would be fetched from the internet each time the note opens. */
export const withoutImages = (html: string) => html.replace(/<img\b(?:"[^"]*"|[^">])*>/gi, '')

/** What to store. Only fields that say something are kept, so a plain note stays a quick note. */
export function noteData(input: Omit<NoteData, 'text' | 'html'> & { html: string }): NoteData {
  // The editor drops empty lines at the end when it opens a note, and puts a line break after each tag.
  // Neither may count as a change.
  const html = withoutImages(input.html)
    .replace(/>\s*\n\s*/g, '>')
    .replace(/(?:<br\s*\/?>\s*)+(?=<\/html>\s*$)/i, '')
  const title = input.title?.trim()
  return {
    text: noteLines(html)
      .map((l) => l.text)
      .join('\n')
      .trim(),
    ...(title && { title }),
    // Anything but bare paragraphs is styling.
    ...(/<(?!\/?(?:html|p|br)\s*\/?>)/i.test(html) && { html }),
    ...(input.photos?.length && { photos: input.photos }),
    ...(input.color && { color: input.color }),
    ...(input.pinned && { pinned: true }),
    ...(input.remindAt && { remindAt: input.remindAt }),
  }
}

export const isEmptyNote = (n: NoteData) => !n.text && !n.title && !n.photos?.length

/** Only words, nothing added to it. It goes away once it is in the accounts, any other note stays. */
export const isQuickNote = (n: NoteData) => Object.keys(n).every((key) => key === 'text')

/**
 * What goes to a form: all of a quick note, or one line of a longer one. There a number can be a date or
 * "milk 2 l", so it is money only on a line that says so. Otherwise `plain` tells the form to leave the amount empty.
 */
export function noteForForm(n: NoteData): { line: string; plain: boolean } {
  if (isQuickNote(n)) return { line: n.text, plain: false }
  const lines = [n.title ?? '', ...n.text.split('\n')].filter((l) => l.trim())
  const priced = lines.find((l) => /[\d০-৯]/.test(l) && hasMoneyWord(l))
  return { line: priced ?? lines[0] ?? '', plain: !priced }
}
