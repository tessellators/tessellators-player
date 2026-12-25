/**
 * The app icon's mark (Prism Play): a play button cut into four tiles. The colours follow the
 * theme (--mark-* in styles.css): the bright yellow and pink of the icon would wash out on light.
 */
export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" strokeWidth={1.6} strokeLinejoin="round">
      <polygon points="4.1,2.1 4.1,10.5 11.4,6.3" style={{ fill: 'var(--mark-top)', stroke: 'var(--mark-top)' }} />
      <polygon points="4.1,13.5 4.1,21.9 11.4,17.7" style={{ fill: 'var(--mark-bottom)', stroke: 'var(--mark-bottom)' }} />
      <polygon points="14,7.8 14,16.2 21.3,12" style={{ fill: 'var(--mark-tip)', stroke: 'var(--mark-tip)' }} />
      <polygon points="5,12 12.3,16.2 12.3,7.8" style={{ fill: 'var(--text)', stroke: 'var(--text)' }} />
    </svg>
  )
}
