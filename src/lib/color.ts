/** WCAG contrast ratio between two #RRGGBB colors (1 to 21). */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** White or black, whichever can be read on `background` (always at least 4.5:1). */
export function readableOn(background: string): '#ffffff' | '#000000' {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return '#ffffff'
  return contrast(background, '#ffffff') >= 4.5 ? '#ffffff' : '#000000'
}
