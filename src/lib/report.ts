const safe = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

type Cell = string
type Table = { title?: string; head?: Cell[]; rows: Cell[][] }

/** A page for the PDF. The last column holds amounts. All text is escaped, because notes can hold anything. */
export function reportHtml({ title, period, tables }: { title: string; period: string; tables: Table[] }): string {
  const row = (tag: 'td' | 'th', cells: Cell[]) =>
    `<tr>${cells.map((c) => `<${tag}>${safe(c)}</${tag}>`).join('')}</tr>`
  const body = tables
    .filter((table) => table.rows.length)
    .map(
      ({ title: name, head, rows }) =>
        `${name ? `<h2>${safe(name)}</h2>` : ''}<table>${head ? `<thead>${row('th', head)}</thead>` : ''}<tbody>${rows
          .map((cells) => row('td', cells))
          .join('')}</tbody></table>`,
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
@page{margin:16mm}body{font:13px/1.6 'Hind Siliguri','Noto Sans Bengali',sans-serif;color:#111}
h1{font-size:22px;margin:0}h2{font-size:16px;margin:22px 0 6px}p{margin:0 0 12px;color:#444}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:5px 8px;text-align:left}
th{background:#eee}th:last-child,td:last-child{text-align:right;white-space:nowrap}tr{page-break-inside:avoid}
</style></head><body><h1>${safe(title)}</h1><p>${safe(period)}</p>${body}</body></html>`
}
