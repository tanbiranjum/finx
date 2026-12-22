import { expect, test } from 'bun:test'

const { isEmptyNote, isQuickNote, noteData, noteForForm, noteLines, textToHtml } = await import('./note')

// As the Android editor writes it.
const HTML = `<html>
<h2>Eid &amp; বাজার</h2>
<p>get <b>two</b>&nbsp;kinds</p>
<br>
<ul data-type="checkbox">
<li>চাল ৫ কেজি</li>
<li checked>oil <i>1 l</i></li>
</ul>
<ul>
<li>dot</li>
</ul>
<ol>
<li>one &lt; two</li>
</ol>
</html>`

test('a styled note is read into lines', () => {
  expect(noteLines(HTML)).toEqual([
    { text: 'Eid & বাজার', heading: true },
    { text: 'get two kinds' },
    { text: '' },
    { text: 'চাল ৫ কেজি', mark: 'todo' },
    { text: 'oil 1 l', mark: 'done' },
    { text: 'dot', mark: 'bullet' },
    { text: 'one < two', mark: 'number' },
  ])
  expect(noteLines('<p>&#2453;&#x995;&#99999999;</p>')).toEqual([{ text: 'কক' }])
})

test('plain text comes back unchanged and stays a quick note', () => {
  for (const text of ['রহিম ৫০০', 'a < b & "c"\n\nd &amp; e']) {
    const note = noteData({ html: textToHtml(text) })
    expect(note).toEqual({ text })
    expect(isQuickNote(note)).toBe(true)
    expect(noteForForm(note)).toBe(text)
  }
})

test('anything added to a note keeps it', () => {
  const html = textToHtml('rice')
  const more = [{ title: 'Bazar' }, { photos: ['notes/1.jpg'] }, { color: 'red' }, { pinned: true }]
  for (const m of more) expect(isQuickNote(noteData({ html, ...m }))).toBe(false)
  expect(isQuickNote(noteData({ html: HTML }))).toBe(false)
  expect(noteForForm(noteData({ html: HTML, title: 'List' }))).toBe('List')
  expect(noteForForm(noteData({ html: textToHtml('milk 2 l\nডিম ১৪৫ টাকা'), title: 'List' }))).toBe('ডিম ১৪৫ টাকা')
})

test('empty notes and web pictures', () => {
  expect(isEmptyNote(noteData({ html: '<html><p></p></html>', title: ' ', color: 'red' }))).toBe(true)
  expect(isEmptyNote(noteData({ html: '', photos: ['notes/1.jpg'] }))).toBe(false)
  expect(noteData({ html: '<p>a<img src="https://x.y/z>.png" width="1"/>b</p>' })).toEqual({ text: 'ab' })
})
