// Accent colours that stay readable, by measured contrast (WCAG 2.2) instead of a brightness guess.

export type RGB = [number, number, number]

const channel = (v: number): number => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Relative luminance, 0 (black) to 1 (white). */
export const luminance = ([r, g, b]: RGB): number => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

export function contrast(a: RGB, b: RGB): number {
  const x = luminance(a) + 0.05
  const y = luminance(b) + 0.05
  return Math.max(x, y) / Math.min(x, y)
}

const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]
/** the dark of the app mark, #1D1830 */
const INK: RGB = [29, 24, 48]
/** The least favourable page background behind text: a white cover on dark, a black cover on light. */
export const PAGE: Record<'dark' | 'light', RGB> = { dark: [78, 78, 84], light: [188, 187, 193] }

/** Moves a colour towards white or black in small steps until `ok` accepts it. */
function shift(rgb: RGB, towards: RGB, ok: (c: RGB) => boolean): RGB {
  for (let i = 0; i <= 50; i++) {
    const c = rgb.map((v, k) => Math.round(v + ((towards[k] - v) * i) / 50)) as RGB
    if (ok(c)) return c
  }
  return towards
}

/** Text on an accent area: dark ink or white, whichever contrasts more. */
export const onAccent = (fill: RGB): RGB => (contrast(fill, INK) > contrast(fill, WHITE) ? INK : WHITE)

export interface Accent {
  /** areas such as the Connect button; text on it reaches 4.5:1 */
  fill: RGB
  on: RGB
  /** accent as text, icon or focus ring; reaches 4.5:1 on the page */
  text: RGB
}

export function accentFor(rgb: RGB, scheme: 'light' | 'dark'): Accent {
  const page = PAGE[scheme]
  const towards = scheme === 'light' ? BLACK : WHITE
  const fill = shift(rgb, towards, (c) => contrast(c, onAccent(c)) >= 4.5 && contrast(c, page) >= (scheme === 'light' ? 3 : 1.8))
  return { fill, on: onAccent(fill), text: shift(rgb, towards, (c) => contrast(c, page) >= 4.5) }
}
