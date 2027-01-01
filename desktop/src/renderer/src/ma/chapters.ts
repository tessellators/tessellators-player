import type { Chapter } from './types'

/** In the order of the book, whatever order the server sent. */
export function sortChapters(list: Chapter[] | null | undefined): Chapter[] {
  return [...(list ?? [])].sort((a, b) => a.start - b.start)
}

/** Where a chapter ends: its own end, else the next one's start, else the end of the book. */
export function chapterEnd(list: Chapter[], i: number, duration: number): number {
  return list[i].end ?? list[i + 1]?.start ?? duration
}

/** Index of the chapter at this position, -1 before the first one. */
export function chapterAt(list: Chapter[], seconds: number): number {
  let at = -1
  while (at + 1 < list.length && list[at + 1].start <= seconds) at++
  return at
}
