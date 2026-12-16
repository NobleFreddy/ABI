/** Rechenlogik für Stundenplan, Ferien, Fehlzeiten und freie Zeitfenster (ohne React, testbar). */
import type { Absence, Holiday, Lesson, Period, SchuleSettings } from '../store/schule'
import { addDays, daysBetween, parseISO, weekStart } from './dates'

export interface TimetableCtx {
  lessons: Lesson[]
  periods: Period[]
  holidays: Holiday[]
  settings: SchuleSettings
}

/** 1 = Montag … 7 = Sonntag */
export const isoDay = (iso: string) => ((parseISO(iso).getDay() + 6) % 7) + 1

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export function holidayOn(iso: string, holidays: Holiday[]): Holiday | null {
  return holidays.find((h) => iso >= h.from && iso <= h.to) ?? null
}

export function isSchoolDay(iso: string, holidays: Holiday[]) {
  return isoDay(iso) <= 5 && !holidayOn(iso, holidays)
}

/** A- oder B-Woche (gezählt in Kalenderwochen ab der Referenzwoche). */
export function weekType(iso: string, settings: SchuleSettings): 'A' | 'B' {
  const weeks = Math.round(daysBetween(weekStart(settings.aWeekRef), weekStart(iso)) / 7)
  return ((weeks % 2) + 2) % 2 === 0 ? 'A' : 'B'
}

export interface LessonSlot extends Lesson {
  start: string
  end: string
}

/** Stunden an einem Tag (leer an Wochenenden, Ferien und Feiertagen). */
export function lessonsOn(iso: string, ctx: TimetableCtx): LessonSlot[] {
  if (!isSchoolDay(iso, ctx.holidays)) return []
  const day = isoDay(iso)
  const wt = ctx.settings.abWeeks ? weekType(iso, ctx.settings) : null
  return ctx.lessons
    .filter((l) => l.day === day && (l.week === 'all' || !wt || l.week === wt))
    .sort((a, b) => a.period - b.period)
    .map((l) => {
      const first = ctx.periods.find((p) => p.n === l.period)
      const last = ctx.periods.find((p) => p.n === l.period + l.span - 1) ?? first
      return { ...l, start: first?.start ?? '', end: last?.end ?? '' }
    })
}

/** Nächster Schultag mit einer Stunde dieses Fachs (strikt nach `after`). */
export function nextLessonDate(subjectId: string, after: string, ctx: TimetableCtx, maxDays = 60): string | null {
  for (let i = 1; i <= maxDays; i++) {
    const d = addDays(after, i)
    if (lessonsOn(d, ctx).some((l) => l.subjectId === subjectId)) return d
  }
  return null
}

/** Aktuelle und nächste Stunde zu einer Uhrzeit. */
export function currentLesson(slots: LessonSlot[], now: string) {
  const t = toMin(now)
  const current = slots.find((s) => s.start && toMin(s.start) <= t && t < toMin(s.end)) ?? null
  const next = slots.find((s) => s.start && toMin(s.start) > t) ?? null
  return { current, next }
}

/** Nächster Schultag nach einem Datum (für die Rückkehr nach einer Fehlzeit). */
export function nextSchoolDay(after: string, holidays: Holiday[]): string {
  let d = addDays(after, 1)
  for (let i = 0; i < 120 && !isSchoolDay(d, holidays); i++) d = addDays(d, 1)
  return d
}

/** Bis wann die Entschuldigung abgegeben sein muss. */
export function excuseDeadline(a: Pick<Absence, 'to'>, ctx: Pick<TimetableCtx, 'holidays' | 'settings'>): string {
  return addDays(nextSchoolDay(a.to, ctx.holidays), ctx.settings.excuseDays)
}

export interface MissedLesson {
  date: string
  period: number
  subjectId: string
  /** Anzahl Unterrichtsstunden (Doppelstunde = 2) */
  count: number
}

/** Welche Stunden durch eine Fehlzeit ausgefallen sind – laut Stundenplan. */
export function missedLessons(a: Pick<Absence, 'from' | 'to' | 'periods'>, ctx: TimetableCtx): MissedLesson[] {
  const out: MissedLesson[] = []
  const days = Math.max(0, daysBetween(a.from, a.to))
  for (let i = 0; i <= Math.min(days, 120); i++) {
    const d = addDays(a.from, i)
    for (const l of lessonsOn(d, ctx)) {
      if (a.periods.length && a.from === a.to) {
        const n = a.periods.filter((p) => p >= l.period && p < l.period + l.span).length
        if (n) out.push({ date: d, period: l.period, subjectId: l.subjectId, count: n })
      } else out.push({ date: d, period: l.period, subjectId: l.subjectId, count: l.span })
    }
  }
  return out
}

export function missedBySubject(absences: Absence[], ctx: TimetableCtx) {
  const map = new Map<string, { total: number; unexcused: number }>()
  for (const a of absences) {
    const unexcused = a.status === 'unentschuldigt'
    for (const m of missedLessons(a, ctx)) {
      const e = map.get(m.subjectId) ?? { total: 0, unexcused: 0 }
      e.total += m.count
      if (unexcused) e.unexcused += m.count
      map.set(m.subjectId, e)
    }
  }
  return map
}

/** Unterrichtsstunden pro Woche je Fach (A/B-Wochen zählen halb). */
export function weeklyHours(lessons: Lesson[], subjectId: string) {
  return lessons.filter((l) => l.subjectId === subjectId).reduce((s, l) => s + l.span * (l.week === 'all' ? 1 : 0.5), 0)
}

export interface Busy {
  start: string
  end: string
}

/**
 * Freie Zeitfenster an einem Tag zwischen `from` und `to` (z. B. nach der Schule bis zum Abend),
 * ohne Schulstunden und belegte Zeiten. Kleine Lücken unter `minMin` Minuten fallen weg.
 */
export function freeWindows(busy: Busy[], from = '14:00', to = '21:00', minMin = 45): Busy[] {
  const blocks = busy
    .filter((b) => b.start && b.end)
    .map((b) => [toMin(b.start), toMin(b.end)] as const)
    .sort((a, b) => a[0] - b[0])
  const out: Busy[] = []
  let cur = toMin(from)
  const end = toMin(to)
  for (const [s, e] of blocks) {
    if (e <= cur) continue
    if (s >= end) break
    if (s - cur >= minMin) out.push({ start: fromMin(cur), end: fromMin(s) })
    cur = Math.max(cur, e)
  }
  if (end - cur >= minMin) out.push({ start: fromMin(cur), end: fromMin(end) })
  return out
}
