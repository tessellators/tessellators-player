/**
 * Settings > About. The same sentence, links and order as on Android (ui/About.kt). The addresses
 * are fixed here and never come from a server; each opens in the browser, and only on a click.
 */
export const OPEN_SOURCE = 'Open source. Free for everyone.'
export const AI_NOTICE = 'Built with agentic AI. No guarantee.'

const REPO = 'https://github.com/tessellators/tessellators-player'
export const ABOUT_LINKS: ReadonlyArray<readonly [label: string, url: string]> = [
  ['Source code', REPO],
  ['Release notes', `${REPO}/releases`],
  ['Privacy policy', `${REPO}/blob/main/PRIVACY.md`],
  ['Licence', `${REPO}/blob/main/LICENSE`],
  ['Report a problem', `${REPO}/issues`]
]
