/**
 * Persönliches: Gewohnheiten, täglicher Check-in (Stimmung, Energie, Schlaf), Journal, Notizen & Ideen.
 * Alles bleibt lokal im Browser.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { todayISO } from '../lib/dates'
import { uid } from './store'

export const LEBEN_KEY = 'kompass-leben'

export type HabitSchedule = { kind: 'daily' } | { kind: 'days'; days: number[] } | { kind: 'weekly'; times: number }

export interface Habit {
  id: string
  name: string
  emoji: string
  color: string
  schedule: HabitSchedule
  /** Ziel pro Tag (1 = abhaken; sonst z. B. 20 Minuten, 10 Seiten) */
  target: number
  unit: string
  archived: boolean
  createdAt: string
}

/** pro Tag: Habit-ID → erreichter Wert */
export type HabitLog = Record<string, Record<string, number>>

export interface DayCheck {
  /** 1 (schlecht) … 5 (super) */
  mood?: number
  energy?: number
  /** Stunden Schlaf */
  sleep?: number
}

export interface JournalEntry {
  prompt: string
  answer: string
  highlight: string
  text: string
  updatedAt: string
}

export interface Note {
  id: string
  title: string
  body: string
  tags: string[]
  pinned: boolean
  /** true = noch unsortiert in der Ideen-Inbox */
  inbox: boolean
  createdAt: string
  updatedAt: string
}

export interface LebenData {
  habits: Habit[]
  habitLog: HabitLog
  days: Record<string, DayCheck>
  journal: Record<string, JournalEntry>
  notes: Note[]
}

/** Farben aus der validierten Kategorien-Palette (feste Reihenfolge, nicht zyklisch) */
export const HABIT_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--cat-${n})`)
const habitColor = (i: number) => HABIT_COLORS[i] ?? 'var(--cat-other)'

export const HABIT_SUGGESTIONS: Pick<Habit, 'name' | 'emoji' | 'target' | 'unit' | 'schedule'>[] = [
  { name: 'Sport', emoji: '🏃', target: 1, unit: '', schedule: { kind: 'weekly', times: 3 } },
  { name: 'Lesen', emoji: '📖', target: 15, unit: 'min', schedule: { kind: 'daily' } },
  { name: 'Instrument üben', emoji: '🎸', target: 20, unit: 'min', schedule: { kind: 'daily' } },
  { name: 'Vokabeln', emoji: '🏛️', target: 1, unit: '', schedule: { kind: 'days', days: [1, 2, 3, 4, 5] } },
  { name: 'Wasser trinken', emoji: '💧', target: 6, unit: 'Gläser', schedule: { kind: 'daily' } },
  { name: 'Handy weg ab 22 Uhr', emoji: '📵', target: 1, unit: '', schedule: { kind: 'daily' } },
  { name: 'Spazieren', emoji: '🚶', target: 1, unit: '', schedule: { kind: 'daily' } },
  { name: 'Meditation', emoji: '🧘', target: 10, unit: 'min', schedule: { kind: 'daily' } },
]

/** Tagesfragen fürs Journal – jeden Tag eine andere. */
export const JOURNAL_PROMPTS = [
  'Wofür bist du heute dankbar?',
  'Was hat dich heute zum Lachen gebracht?',
  'Was hast du heute gelernt – in der Schule oder außerhalb?',
  'Worauf bist du heute stolz?',
  'Was würdest du an heute ändern, wenn du könntest?',
  'Wer hat dir heute gutgetan – und warum?',
  'Was beschäftigt dich gerade am meisten?',
  'Was war heute leichter als gedacht?',
  'Was möchtest du morgen besser machen?',
  'Welcher Moment heute war richtig gut?',
  'Was hat dir heute Energie gegeben, was hat sie dir genommen?',
  'Woran merkst du gerade, dass du Fortschritte machst?',
  'Was würdest du deinem Ich von vor einem Jahr erzählen?',
  'Was möchtest du nach dem Abi unbedingt machen?',
  'Welche Kleinigkeit hat deinen Tag schöner gemacht?',
  'Worüber hast du heute nachgedacht, das nichts mit der Schule zu tun hat?',
  'Was hat dich heute überrascht?',
  'Wem möchtest du mal Danke sagen?',
  'Was gibt dir gerade Ruhe?',
  'Was war heute die größte Herausforderung – und wie bist du damit umgegangen?',
  'Was ist dir diese Woche gut gelungen?',
]

export const defaultLeben = (): LebenData => ({ habits: [], habitLog: {}, days: {}, journal: {}, notes: [] })

export function normalizeLeben(raw: Partial<LebenData>): LebenData {
  return {
    habits: (raw.habits ?? []).map(
      (h) => ({ emoji: '✓', color: HABIT_COLORS[0], schedule: { kind: 'daily' }, target: 1, unit: '', archived: false, createdAt: todayISO(), ...(h as Partial<Habit>) }) as Habit,
    ),
    habitLog: raw.habitLog ?? {},
    days: raw.days ?? {},
    journal: raw.journal ?? {},
    notes: (raw.notes ?? []).map((n) => ({ body: '', tags: [], pinned: false, inbox: false, ...(n as Partial<Note>) }) as Note),
  }
}

export const pickLeben = (s: LebenData): LebenData => ({ habits: s.habits, habitLog: s.habitLog, days: s.days, journal: s.journal, notes: s.notes })

interface LebenActions {
  addHabit: (h: Partial<Habit> & Pick<Habit, 'name'>) => string
  updateHabit: (id: string, patch: Partial<Habit>) => void
  removeHabit: (id: string) => void
  moveHabit: (id: string, dir: -1 | 1) => void
  /** Wert für einen Tag setzen (0 = entfernen) */
  setHabitValue: (date: string, habitId: string, value: number) => void
  setDay: (date: string, patch: Partial<DayCheck>) => void
  setJournal: (date: string, patch: Partial<JournalEntry>) => void
  addNote: (n: Partial<Note>) => string
  updateNote: (id: string, patch: Partial<Note>) => void
  removeNote: (id: string) => void
  replaceAll: (d: LebenData) => void
  resetAll: () => void
}

export const useLeben = create<LebenData & LebenActions>()(
  persist(
    (set) => ({
      ...defaultLeben(),
      addHabit: (h) => {
        const id = uid()
        set((s) => ({
          habits: [
            ...s.habits,
            {
              emoji: '✓',
              color: habitColor(s.habits.length),
              schedule: { kind: 'daily' },
              target: 1,
              unit: '',
              archived: false,
              createdAt: todayISO(),
              ...h,
              id,
            },
          ],
        }))
        return id
      },
      updateHabit: (id, patch) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) })),
      removeHabit: (id) =>
        set((s) => {
          const habitLog: HabitLog = {}
          for (const [d, v] of Object.entries(s.habitLog)) {
            const rest = { ...v }
            delete rest[id]
            if (Object.keys(rest).length) habitLog[d] = rest
          }
          return { habits: s.habits.filter((h) => h.id !== id), habitLog }
        }),
      moveHabit: (id, dir) =>
        set((s) => {
          const i = s.habits.findIndex((h) => h.id === id)
          const j = i + dir
          if (i < 0 || j < 0 || j >= s.habits.length) return {}
          const habits = [...s.habits]
          ;[habits[i], habits[j]] = [habits[j], habits[i]]
          return { habits }
        }),
      setHabitValue: (date, habitId, value) =>
        set((s) => {
          const day = { ...(s.habitLog[date] ?? {}) }
          if (value > 0) day[habitId] = value
          else delete day[habitId]
          const habitLog = { ...s.habitLog, [date]: day }
          if (!Object.keys(day).length) delete habitLog[date]
          return { habitLog }
        }),
      setDay: (date, patch) => set((s) => ({ days: { ...s.days, [date]: { ...(s.days[date] ?? {}), ...patch } } })),
      setJournal: (date, patch) =>
        set((s) => {
          const prev = s.journal[date] ?? { prompt: '', answer: '', highlight: '', text: '', updatedAt: '' }
          return { journal: { ...s.journal, [date]: { ...prev, ...patch, updatedAt: new Date().toISOString() } } }
        }),
      addNote: (n) => {
        const id = uid()
        const now = new Date().toISOString()
        set((s) => ({ notes: [{ title: '', body: '', tags: [], pinned: false, inbox: false, ...n, id, createdAt: now, updatedAt: now }, ...s.notes] }))
        return id
      },
      updateNote: (id, patch) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)) })),
      removeNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
      replaceAll: (d) => set(normalizeLeben(d)),
      resetAll: () => set(defaultLeben()),
    }),
    {
      name: LEBEN_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickLeben(s),
      merge: (persisted, current) => ({ ...current, ...normalizeLeben((persisted ?? {}) as Partial<LebenData>) }),
    },
  ),
)
