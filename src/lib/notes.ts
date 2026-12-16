/** Notizen: [[Verlinkungen]], Rückverweise, Tags (ohne React, testbar). */
import type { Note } from '../store/leben'

export const noteTitle = (n: Pick<Note, 'title' | 'body'>) => n.title.trim() || n.body.trim().split('\n')[0].slice(0, 60) || 'Ohne Titel'

/** Alle [[Titel]]-Verweise im Text (ohne Duplikate, Groß-/Kleinschreibung egal). */
export function extractLinks(body: string): string[] {
  const seen = new Map<string, string>()
  for (const m of body.matchAll(/\[\[([^\]\n]{1,80})\]\]/g)) {
    const t = m[1].trim()
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t)
  }
  return [...seen.values()]
}

/** #tags im Text */
export function extractTags(body: string): string[] {
  return [...new Set([...body.matchAll(/(^|\s)#([\p{L}\d_-]{2,30})/gu)].map((m) => m[2].toLowerCase()))]
}

export function findByTitle(notes: Note[], title: string): Note | undefined {
  const t = title.trim().toLowerCase()
  return notes.find((n) => noteTitle(n).toLowerCase() === t)
}

/** Notizen, die auf diese Notiz verweisen. */
export function backlinks(notes: Note[], note: Note): Note[] {
  const t = noteTitle(note).toLowerCase()
  return notes.filter((n) => n.id !== note.id && extractLinks(n.body).some((l) => l.toLowerCase() === t))
}
