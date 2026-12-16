/**
 * Schule: Fächer, Stundenplan (auch A/B-Wochen), Ferien und Fehlzeiten.
 * Hausaufgaben und Klausuren liegen als Aufgaben bzw. Termine (Bereich „Schule“) im zentralen Speicher.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { SubjectId } from '../content/types'
import { uid } from './store'

export const SCHULE_KEY = 'kompass-schule'

export interface SchoolSubject {
  id: string
  name: string
  short: string
  color: string
  teacher: string
  room: string
  kind: 'LK' | 'GK' | 'AG' | 'sonst'
  /** Verknüpfung zum Abifach (für Lernzeit und Prüfungen) */
  abiSubjectId?: SubjectId | null
}

export interface Period {
  n: number
  start: string
  end: string
}

export type WeekKind = 'all' | 'A' | 'B'

export interface Lesson {
  id: string
  /** 1 = Montag … 5 = Freitag */
  day: number
  period: number
  /** 1 = Einzelstunde, 2 = Doppelstunde */
  span: number
  subjectId: string
  room: string
  week: WeekKind
}

export interface Holiday {
  id: string
  label: string
  from: string
  to: string
}

export type AbsenceStatus = 'offen' | 'abgegeben' | 'entschuldigt' | 'unentschuldigt'

export interface Absence {
  id: string
  from: string
  to: string
  /** leer = ganzer Tag; sonst nur diese Stunden (nur bei eintägigen Fehlzeiten) */
  periods: number[]
  reason: string
  status: AbsenceStatus
  submittedAt?: string
  note: string
}

export interface SchuleSettings {
  abWeeks: boolean
  /** ein Montag, an dem eine A-Woche beginnt */
  aWeekRef: string
  /** Frist für die Entschuldigung in Tagen nach der Rückkehr */
  excuseDays: number
}

export interface SchuleData {
  subjects: SchoolSubject[]
  periods: Period[]
  lessons: Lesson[]
  holidays: Holiday[]
  absences: Absence[]
  settings: SchuleSettings
}

/** Übliche Stundenzeiten – lassen sich im Stundenplan anpassen. */
export const DEFAULT_PERIODS: Period[] = [
  { n: 1, start: '07:55', end: '08:40' },
  { n: 2, start: '08:45', end: '09:30' },
  { n: 3, start: '09:50', end: '10:35' },
  { n: 4, start: '10:40', end: '11:25' },
  { n: 5, start: '11:45', end: '12:30' },
  { n: 6, start: '12:35', end: '13:20' },
  { n: 7, start: '13:30', end: '14:15' },
  { n: 8, start: '14:20', end: '15:05' },
  { n: 9, start: '15:15', end: '16:00' },
  { n: 10, start: '16:05', end: '16:50' },
]

/** Ferien und Feiertage NRW (Ferienordnung des Schulministeriums) bis zum Sommer 2027. */
export const NRW_HOLIDAYS: Omit<Holiday, 'id'>[] = [
  { label: 'Weihnachtsferien', from: '2026-12-23', to: '2027-01-06' },
  { label: 'Osterferien', from: '2027-03-22', to: '2027-04-03' },
  { label: 'Christi Himmelfahrt', from: '2027-05-06', to: '2027-05-06' },
  { label: 'Pfingstmontag', from: '2027-05-17', to: '2027-05-17' },
  { label: 'Pfingstferien', from: '2027-05-18', to: '2027-05-18' },
  { label: 'Fronleichnam', from: '2027-05-27', to: '2027-05-27' },
  { label: 'Sommerferien', from: '2027-07-19', to: '2027-08-31' },
]

/** Farben aus der validierten Kategorien-Palette (feste Reihenfolge); ab dem 9. Fach neutral – die Schrift trägt die Zuordnung. */
export const SUBJECT_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--cat-${n})`)
export const colorForIndex = (i: number) => SUBJECT_COLORS[i] ?? 'var(--cat-other)'

export const ABSENCE_STATUS: Record<AbsenceStatus, { label: string; tone: 'amber' | 'blue' | 'green' | 'red' }> = {
  offen: { label: 'Entschuldigung offen', tone: 'amber' },
  abgegeben: { label: 'abgegeben', tone: 'blue' },
  entschuldigt: { label: 'entschuldigt', tone: 'green' },
  unentschuldigt: { label: 'unentschuldigt', tone: 'red' },
}

export const defaultSchule = (): SchuleData => ({
  subjects: [],
  periods: DEFAULT_PERIODS,
  lessons: [],
  holidays: NRW_HOLIDAYS.map((h, i) => ({ ...h, id: `nrw-${i}` })),
  absences: [],
  settings: { abWeeks: false, aWeekRef: '2026-08-31', excuseDays: 7 },
})

export function normalizeSchule(raw: Partial<SchuleData>): SchuleData {
  const d = defaultSchule()
  return {
    subjects: (raw.subjects ?? []).map((s) => ({ teacher: '', room: '', kind: 'GK', color: 'var(--cat-other)', short: '', ...(s as Partial<SchoolSubject>) }) as SchoolSubject),
    periods: raw.periods?.length ? raw.periods : d.periods,
    lessons: (raw.lessons ?? []).map((l) => ({ span: 1, room: '', week: 'all', ...(l as Partial<Lesson>) }) as Lesson),
    holidays: raw.holidays ?? d.holidays,
    absences: (raw.absences ?? []).map((a) => ({ periods: [], reason: '', status: 'offen', note: '', ...(a as Partial<Absence>) }) as Absence),
    settings: { ...d.settings, ...(raw.settings ?? {}) },
  }
}

export const pickSchule = (s: SchuleData): SchuleData => ({
  subjects: s.subjects,
  periods: s.periods,
  lessons: s.lessons,
  holidays: s.holidays,
  absences: s.absences,
  settings: s.settings,
})

interface SchuleActions {
  addSubject: (s: Partial<SchoolSubject> & Pick<SchoolSubject, 'name'>) => string
  updateSubject: (id: string, patch: Partial<SchoolSubject>) => void
  removeSubject: (id: string) => void
  setPeriods: (p: Period[]) => void
  setLesson: (l: Omit<Lesson, 'id'>) => void
  removeLesson: (id: string) => void
  addHoliday: (h: Omit<Holiday, 'id'>) => void
  removeHoliday: (id: string) => void
  addAbsence: (a: Partial<Absence> & Pick<Absence, 'from' | 'to'>) => string
  updateAbsence: (id: string, patch: Partial<Absence>) => void
  removeAbsence: (id: string) => void
  setSettings: (patch: Partial<SchuleSettings>) => void
  replaceAll: (d: SchuleData) => void
  resetAll: () => void
}

export const useSchule = create<SchuleData & SchuleActions>()(
  persist(
    (set) => ({
      ...defaultSchule(),
      addSubject: (s) => {
        const id = uid()
        set((st) => ({
          subjects: [
            ...st.subjects,
            {
              short: s.name.slice(0, 2).toUpperCase(),
              color: colorForIndex(st.subjects.length),
              teacher: '',
              room: '',
              kind: 'GK',
              ...s,
              id,
            },
          ],
        }))
        return id
      },
      updateSubject: (id, patch) => set((s) => ({ subjects: s.subjects.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSubject: (id) => set((s) => ({ subjects: s.subjects.filter((x) => x.id !== id), lessons: s.lessons.filter((l) => l.subjectId !== id) })),
      setPeriods: (periods) => set({ periods: [...periods].sort((a, b) => a.n - b.n) }),
      // ersetzt Stunden, die sich mit der neuen überschneiden (gleicher Tag, gleiche Woche)
      setLesson: (l) =>
        set((s) => {
          const clash = (x: Lesson) =>
            x.day === l.day &&
            (x.week === 'all' || l.week === 'all' || x.week === l.week) &&
            x.period < l.period + l.span &&
            l.period < x.period + x.span
          return { lessons: [...s.lessons.filter((x) => !clash(x)), { ...l, id: uid() }] }
        }),
      removeLesson: (id) => set((s) => ({ lessons: s.lessons.filter((l) => l.id !== id) })),
      addHoliday: (h) => set((s) => ({ holidays: [...s.holidays, { ...h, id: uid() }].sort((a, b) => a.from.localeCompare(b.from)) })),
      removeHoliday: (id) => set((s) => ({ holidays: s.holidays.filter((h) => h.id !== id) })),
      addAbsence: (a) => {
        const id = uid()
        set((s) => ({ absences: [...s.absences, { periods: [], reason: '', status: 'offen', note: '', ...a, id }] }))
        return id
      },
      updateAbsence: (id, patch) => set((s) => ({ absences: s.absences.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      removeAbsence: (id) => set((s) => ({ absences: s.absences.filter((a) => a.id !== id) })),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      replaceAll: (d) => set(normalizeSchule(d)),
      resetAll: () => set(defaultSchule()),
    }),
    {
      name: SCHULE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickSchule(s),
      merge: (persisted, current) => ({ ...current, ...normalizeSchule((persisted ?? {}) as Partial<SchuleData>) }),
    },
  ),
)
