/** The app icon's mark (Prism Play): a play button cut into four tiles. The centre tile follows the theme. */
export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" strokeWidth={1.6} strokeLinejoin="round">
      <polygon points="4.1,2.1 4.1,10.5 11.4,6.3" fill="#8b6cff" stroke="#8b6cff" />
      <polygon points="4.1,13.5 4.1,21.9 11.4,17.7" fill="#ff5fa2" stroke="#ff5fa2" />
      <polygon points="14,7.8 14,16.2 21.3,12" fill="#ffc94d" stroke="#ffc94d" />
      <polygon points="5,12 12.3,16.2 12.3,7.8" fill="var(--text)" stroke="var(--text)" />
    </svg>
  )
}
