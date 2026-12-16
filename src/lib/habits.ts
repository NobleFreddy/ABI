/** Gewohnheiten: Plan, Serien, Quoten, Zusammenhänge (ohne React, testbar). */
import type { DayCheck, Habit, HabitLog, JournalEntry } from '../store/leben'
import { JOURNAL_PROMPTS } from '../store/leben'
import { addDays, daysBetween, parseISO, weekStart } from './dates'

export const isDone = (h: Habit, log: HabitLog, date: string) => (log[date]?.[h.id] ?? 0) >= h.target

/** Ist die Gewohnheit an diesem Tag geplant? (Wochenziele: jeder Tag zählt) */
export function isScheduled(h: Habit, date: string) {
  if (h.schedule.kind === 'days') return h.schedule.days.includes(parseISO(date).getDay())
  return true
}

/** Wie oft in der Woche von `date` erledigt. */
export function weekCount(h: Habit, log: HabitLog, date: string) {
  const ws = weekStart(date)
  let n = 0
  for (let i = 0; i < 7; i++) if (isDone(h, log, addDays(ws, i))) n++
  return n
}

/**
 * Aktuelle Serie.
 * - täglich / an bestimmten Tagen: geplante Tage in Folge erledigt. Ein heute noch offener Tag bricht die Serie nicht.
 * - Wochenziel: Wochen in Folge mit erreichtem Ziel. Die laufende Woche zählt erst, wenn sie geschafft ist.
 */
export function habitStreak(h: Habit, log: HabitLog, today: string): number {
  if (h.schedule.kind === 'weekly') {
    const times = h.schedule.times
    let ws = weekStart(today)
    let n = 0
    if (weekCount(h, log, ws) >= times) n++
    ws = addDays(ws, -7)
    for (let i = 0; i < 260 && weekCount(h, log, ws) >= times; i++) {
      n++
      ws = addDays(ws, -7)
    }
    return n
  }
  let d = today
  let n = 0
  if (isScheduled(h, d) && !isDone(h, log, d)) d = addDays(d, -1)
  for (let i = 0; i < 1000; i++) {
    if (d < h.createdAt && !isDone(h, log, d)) break
    if (isScheduled(h, d)) {
      if (!isDone(h, log, d)) break
      n++
    }
    d = addDays(d, -1)
  }
  return n
}

/** Längste Serie in der Vergangenheit (nur Tages-Gewohnheiten; Wochenziele in Wochen). */
export function bestStreak(h: Habit, log: HabitLog, today: string): number {
  const dates = Object.keys(log).filter((d) => log[d][h.id] != null).sort()
  if (!dates.length) return 0
  let best = 0
  if (h.schedule.kind === 'weekly') {
    let ws = weekStart(dates[0])
    let run = 0
    while (ws <= today) {
      if (weekCount(h, log, ws) >= h.schedule.times) best = Math.max(best, ++run)
      else run = 0
      ws = addDays(ws, 7)
    }
    return best
  }
  let run = 0
  for (let d = dates[0]; d <= today; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue
    if (isDone(h, log, d)) best = Math.max(best, ++run)
    else if (d !== today) run = 0
  }
  return best
}

/** Erfolgsquote in den letzten `days` Tagen (seit Anlage). */
export function completionRate(h: Habit, log: HabitLog, today: string, days = 30): number | null {
  const from = [addDays(today, -(days - 1)), h.createdAt].sort()[1]
  if (h.schedule.kind === 'weekly') {
    const weeks = Math.max(1, Math.ceil((daysBetween(from, today) + 1) / 7))
    let met = 0
    for (let ws = weekStart(today), i = 0; i < weeks; i++, ws = addDays(ws, -7)) {
      met += Math.min(1, weekCount(h, log, ws) / h.schedule.times)
    }
    return met / weeks
  }
  let planned = 0
  let done = 0
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (!isScheduled(h, d)) continue
    // heute nur mitzählen, wenn schon erledigt
    if (d === today && !isDone(h, log, d)) continue
    planned++
    if (isDone(h, log, d)) done++
  }
  return planned ? done / planned : null
}

/** Tagesfrage – jeden Tag eine andere, für ein Datum immer dieselbe. */
export function promptFor(date: string) {
  const n = Math.round(parseISO(date).getTime() / 86400000)
  return JOURNAL_PROMPTS[((n % JOURNAL_PROMPTS.length) + JOURNAL_PROMPTS.length) % JOURNAL_PROMPTS.length]
}

export const hasJournal = (e: JournalEntry | undefined) => !!e && !!(e.answer.trim() || e.text.trim() || e.highlight.trim())

/** Schreibserie im Journal. */
export function journalStreak(journal: Record<string, JournalEntry>, today: string) {
  let d = hasJournal(journal[today]) ? today : addDays(today, -1)
  let n = 0
  while (hasJournal(journal[d])) {
    n++
    d = addDays(d, -1)
  }
  return n
}

// ------------------------------------------------------------------ Zusammenhänge

export interface Insight {
  id: string
  text: string
  /** Stärke 0…1 zum Sortieren */
  weight: number
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length < 3 || xs.length !== ys.length) return null
  const mx = mean(xs)
  const my = mean(ys)
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    dx += (xs[i] - mx) ** 2
    dy += (ys[i] - my) ** 2
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : null
}

const fmt1 = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/**
 * Sucht einfache Zusammenhänge in den letzten `days` Tagen:
 * - Stimmung und Lernzeit an Tagen mit vs. ohne eine Gewohnheit
 * - Schlaf und Stimmung
 * Nur mit genug Daten (mind. `minN` Tage je Gruppe) und deutlichem Unterschied.
 */
export function findInsights(
  input: { habits: Habit[]; log: HabitLog; days: Record<string, DayCheck>; studyByDay: Map<string, number> },
  today: string,
  opts: { days?: number; minN?: number } = {},
): Insight[] {
  const span = opts.days ?? 60
  const minN = opts.minN ?? 5
  const from = addDays(today, -(span - 1))
  const dates: string[] = []
  for (let d = from; d <= today; d = addDays(d, 1)) dates.push(d)
  // nur Tage, an denen überhaupt etwas eingetragen wurde – sonst zählen Tage ohne App-Nutzung als „ohne Gewohnheit“
  const tracked = dates.filter((d) => {
    const c = input.days[d]
    const any = (c && (c.mood != null || c.sleep != null || c.energy != null)) || Object.keys(input.log[d] ?? {}).length > 0 || (input.studyByDay.get(d) ?? 0) > 0
    return any && (d !== today || c?.mood != null)
  })
  const out: Insight[] = []

  for (const h of input.habits.filter((x) => !x.archived)) {
    const active = tracked.filter((d) => d >= h.createdAt && isScheduled(h, d))
    const withH = active.filter((d) => isDone(h, input.log, d))
    const without = active.filter((d) => !isDone(h, input.log, d))

    const moodW = withH.map((d) => input.days[d]?.mood).filter((x): x is number => x != null)
    const moodO = without.map((d) => input.days[d]?.mood).filter((x): x is number => x != null)
    if (moodW.length >= minN && moodO.length >= minN) {
      const diff = mean(moodW) - mean(moodO)
      if (Math.abs(diff) >= 0.4)
        out.push({
          id: `mood-${h.id}`,
          weight: Math.min(1, Math.abs(diff) / 2),
          text:
            diff > 0
              ? `An Tagen mit „${h.name}“ ist deine Stimmung im Schnitt besser (${fmt1(mean(moodW))} statt ${fmt1(mean(moodO))} von 5).`
              : `An Tagen mit „${h.name}“ ist deine Stimmung im Schnitt etwas schlechter (${fmt1(mean(moodW))} statt ${fmt1(mean(moodO))} von 5).`,
        })
    }

    const studyW = withH.map((d) => input.studyByDay.get(d) ?? 0)
    const studyO = without.map((d) => input.studyByDay.get(d) ?? 0)
    if (studyW.length >= minN && studyO.length >= minN) {
      const a = mean(studyW)
      const b = mean(studyO)
      if (Math.max(a, b) >= 15 && Math.abs(a - b) >= 15 && Math.abs(a - b) / Math.max(a, b) >= 0.25)
        out.push({
          id: `study-${h.id}`,
          weight: Math.min(1, Math.abs(a - b) / Math.max(a, b)),
          text:
            a > b
              ? `An Tagen mit „${h.name}“ lernst du im Schnitt länger (${Math.round(a)} statt ${Math.round(b)} Minuten).`
              : `An Tagen mit „${h.name}“ lernst du im Schnitt weniger (${Math.round(a)} statt ${Math.round(b)} Minuten).`,
        })
    }
  }

  const pairs = tracked.filter((d) => input.days[d]?.sleep != null && input.days[d]?.mood != null)
  if (pairs.length >= Math.max(7, minN)) {
    const r = pearson(
      pairs.map((d) => input.days[d].sleep!),
      pairs.map((d) => input.days[d].mood!),
    )
    if (r != null && Math.abs(r) >= 0.3) {
      const good = pairs.filter((d) => input.days[d].sleep! >= 7.5).map((d) => input.days[d].mood!)
      const bad = pairs.filter((d) => input.days[d].sleep! < 7).map((d) => input.days[d].mood!)
      const extra = good.length >= 3 && bad.length >= 3 ? ` (ab 7,5 h Schlaf: ${fmt1(mean(good))}, unter 7 h: ${fmt1(mean(bad))} von 5)` : ''
      out.push({
        id: 'sleep-mood',
        weight: Math.abs(r),
        text: r > 0 ? `Je mehr du schläfst, desto besser ist meist deine Stimmung${extra}.` : `Mehr Schlaf geht bei dir bisher nicht mit besserer Stimmung einher${extra}.`,
      })
    }
  }

  const sleepStudy = tracked.filter((d) => input.days[d]?.sleep != null)
  if (sleepStudy.length >= Math.max(10, minN)) {
    const r = pearson(
      sleepStudy.map((d) => input.days[d].sleep!),
      sleepStudy.map((d) => input.studyByDay.get(d) ?? 0),
    )
    if (r != null && r >= 0.35) out.push({ id: 'sleep-study', weight: r, text: 'Nach Nächten mit mehr Schlaf lernst du tendenziell länger.' })
  }

  return out.sort((a, b) => b.weight - a.weight)
}
