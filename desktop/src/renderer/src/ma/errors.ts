/** The app's own reasons, next to Music Assistant's error codes. */
export const NOT_CONNECTED = -1
export const NO_ANSWER = -2

/**
 * An error in plain words: what happened and what to do. Never a code or the server's raw text.
 * Codes: `music_assistant_models/errors.py`. Android has the same texts in `ma/ErrorText.kt`.
 */
export function errorText(e: unknown): string {
  // by name, not instanceof: this file has no imports, so the unit tests can load it alone
  switch (e instanceof Error && e.name === 'MAError' ? (e as Error & { code: number }).code : null) {
    case NOT_CONNECTED:
      return 'Not connected to Music Assistant. The app reconnects by itself. Try again in a moment.'
    case NO_ANSWER:
      return 'Music Assistant took too long to answer. Try again.'
    case 1:
      return "This music service isn't available right now. Try again later."
    case 2:
      return "Music Assistant can't find this any more. Search for it again."
    case 6:
    case 18:
      return 'The music service refused access. Check its sign-in in Music Assistant.'
    case 7:
    case 13:
      return "This can't be played. Try another version of it."
    case 8:
      return 'The queue is empty. Add some music first.'
    case 9:
    case 19:
      return "That isn't possible here. Try another player or music service."
    case 10:
      return "This player isn't available. Turn it on or pick another one."
    case 11:
      return "The player didn't follow. Check that it is on, then try again."
    case 20:
    case 21:
    case 23:
      return 'Music Assistant no longer accepts the token. Enter a new one in Settings.'
    case 22:
      return "Your Music Assistant user isn't allowed to do this. Ask whoever runs the server."
    case 16:
    case 17:
    case 24:
    case 25:
      return 'Busy right now. Try again in a moment.'
    default:
      return "That didn't work. Try again. If it keeps happening, Music Assistant's log says why."
  }
}
