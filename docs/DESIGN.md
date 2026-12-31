# Design principles

These guide every change. When in doubt, cut.

1. **Every element has a job.** If a control or label does not help on the screen it is on, it moves to where it helps, or goes. Examples: volume belongs to the player, so it lives in the player sheet, not on Now Playing; Settings is one button in the same corner of every screen, far from the play button.
2. **Calm, not busy.** One clear primary action per screen. No pulsing indicators, no decoration that competes with the cover art.
3. **The cover sets the mood.** Colours are derived from the current artwork, so the app looks different with every album and never fights it.
4. **Native on each platform.** Android follows Material 3 (expressive components, type scale, 48 dp touch targets, edge-to-edge, system media controls). The desktop app is frameless and keyboard-friendly, with a mini player.
5. **Show what matters to listeners.** The format line (codec, bit depth, sample rate, gold for hi-res) is there because people who run Music Assistant care about it.
6. **Thumb reach on phones.** The things you change often (player, queue, transport) sit in the lower half.
7. **Discoverable actions.** Whatever plays on a tap has a visible "more" button. A cover that opens a page has its actions on that page. Long-press is a shortcut, never the only way.
8. **Nothing personal in the product.** No built-in addresses, names or sources. The app learns everything from the user's own Music Assistant.
9. **Security before convenience.** Encrypted tokens, no telemetry, plain http only on private networks.

Typography: Inter, used on both platforms; on Android set to the Material 3 type scale.

Themes (desktop): System (default), Light and Dark. Both share one structure: the blurred cover backdrop, glass panels and the accent from the cover. Dark sits on `#07070b` with white text and tints; Light sits on `#f4f3f8` with near-black text (`#15151f`), white glass and a brighter, less saturated backdrop. On Light, pale accents are darkened until they hold 3:1 against the background, and hi-res gold turns deep amber. All colours are tokens in `:root` and `:root[data-theme='light']` in `styles.css`; new styles use the tokens (`--fg-rgb`, `--bg-rgb`, `--sink-rgb`, `--menu-bg`), never literal white or black, except over cover art.

Icons: Lucide outlines with a line width of 1.75 on both platforms. Filled icons are only for play, pause, previous, next and an active state, such as a liked heart. Desktop uses `lucide-react`; Android has the same drawings as vector files, written by `node scripts/icons.mjs` in `android/`.

Words: labels are written like sentences, never in capitals. An error says what happened and what to do, without codes or the server's own text; both apps share the wording (`ma/errors.ts`, `ma/ErrorText.kt`).

Shapes, weights, motion: corner sizes 8, 12, 16, 24 and 28 or fully round; font weights 400, 500, 600 and 700; durations 120, 180 and 350 ms, and 1200 ms only for the backdrop. Only opacity and transform move, so nothing is laid out or painted again on the way. Endless loops, such as the spinner, have their own pace. On desktop `test/style.test.mjs` checks this.

Themes (Android): the same three choices in Settings, stored in DataStore. The Material 3 expressive scheme is built from the cover in either mode (MaterialKolor `isDark`); hi-res gold turns deep amber on light surfaces, and status and navigation bar icons follow the theme.

Layout (Android): every screen starts with the same bar (`ui/Bar.kt`), with Settings at its right end. All content starts 16 dp from the edge, 24 dp in Now playing, and rows of covers scroll to the edge. The filled pill is the open view, outlined chips narrow the list and scroll away with it. The row that plays has the accent colour on its title, not a coloured block. Settings are grouped by what they are about, and what deletes something comes after what changes something. In Now playing the cover takes the room that is left, so the controls fit at every size; on its side the phone shows them next to each other.
