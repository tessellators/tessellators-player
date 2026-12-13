# Design principles

These guide every change. When in doubt, cut.

1. **Every element has a job.** If a control or label does not help on the screen it is on, it moves to where it helps, or goes. Examples: volume belongs to the speaker, so it lives in the speaker sheet, not on Now Playing; settings live in a menu, not next to the play button.
2. **Calm, not busy.** One clear primary action per screen. No pulsing indicators, no decoration that competes with the cover art.
3. **The cover sets the mood.** Colours are derived from the current artwork, so the app looks different with every album and never fights it.
4. **Native on each platform.** Android follows Material 3 (expressive components, type scale, 48 dp touch targets, edge-to-edge, system media controls). The desktop app is frameless and keyboard-friendly, with a mini player.
5. **Show what matters to listeners.** The format line (codec, bit depth, sample rate, gold for hi-res) is there because people who run Music Assistant care about it.
6. **Thumb reach on phones.** The things you change often (speaker, queue, transport) sit in the lower half.
7. **Discoverable actions.** Every list row has a visible "more" button; long-press is a shortcut, never the only way.
8. **Nothing personal in the product.** No built-in addresses, names or sources. The app learns everything from the user's own Music Assistant.
9. **Security before convenience.** Encrypted tokens, no telemetry, plain http only on private networks.

Typography: Inter, used on both platforms; on Android set to the Material 3 type scale.
