import { describe, expect, it } from 'vitest'
import type { Habit, HabitLog } from '../store/leben'
import { addDays } from './dates'
import { bestStreak, completionRate, findInsights, habitStreak, journalStreak, promptFor } from './habits'
import { backlinks, extractLinks, extractTags } from './notes'

const T = '2026-12-16' // Mittwoch
const H = (p: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'Sport', emoji: '🏃', color: '#000', schedule: { kind: 'daily' }, target: 1, unit: '', archived: false, createdAt: '2026-11-01', ...p })
const logFor = (dates: string[], id = 'h', v = 1): HabitLog => Object.fromEntries(dates.map((d) => [d, { [id]: v }]))
const back = (n: number) => Array.from({ length: n }, (_, i) => addDays(T, -i))

describe('Serien', () => {
  it('täglich: heute noch offen bricht die Serie nicht', () => {
    const log = logFor([addDays(T, -1), addDays(T, -2), addDays(T, -3)])
    expect(habitStreak(H(), log, T)).toBe(3)
    expect(habitStreak(H(), { ...log, [T]: { h: 1 } }, T)).toBe(4)
    expect(habitStreak(H(), logFor([addDays(T, -2)]), T)).toBe(0)
  })

  it('Ziel mit Menge: erst ab Zielwert erledigt', () => {
    const h = H({ target: 20, unit: 'min' })
    expect(habitStreak(h, { [T]: { h: 15 } }, T)).toBe(0)
    expect(habitStreak(h, { [T]: { h: 25 } }, T)).toBe(1)
  })

  it('nur an bestimmten Tagen: freie Tage zählen nicht als Lücke', () => {
    // Mo–Fr; Wochenende 12./13.12. ausgelassen
    const h = H({ schedule: { kind: 'days', days: [1, 2, 3, 4, 5] } })
    const log = logFor(['2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11', '2026-12-10'])
    expect(habitStreak(h, log, T)).toBe(5)
  })

  it('Wochenziel: Wochen in Folge, laufende Woche zählt erst wenn geschafft', () => {
    const h = H({ schedule: { kind: 'weekly', times: 2 } })
    const log = logFor(['2026-12-08', '2026-12-10', '2026-12-01', '2026-12-03', '2026-12-14'])
    expect(habitStreak(h, log, T)).toBe(2)
    expect(habitStreak(h, { ...log, [T]: { h: 1 } }, T)).toBe(3)
    expect(bestStreak(h, { ...log, [T]: { h: 1 } }, T)).toBe(3)
  })

  it('beste Serie und Quote', () => {
    const log = logFor([...back(3), addDays(T, -5), addDays(T, -6), addDays(T, -7), addDays(T, -8)])
    expect(bestStreak(H(), log, T)).toBe(4)
    expect(completionRate(H({ createdAt: addDays(T, -9) }), log, T, 30)).toBeCloseTo(7 / 10)
  })
})

describe('Journal', () => {
  it('Tagesfrage ist pro Datum fest und wechselt täglich', () => {
    expect(promptFor(T)).toBe(promptFor(T))
    expect(promptFor(T)).not.toBe(promptFor(addDays(T, 1)))
  })
  it('Schreibserie', () => {
    const e = (text: string) => ({ prompt: '', answer: '', highlight: '', text, updatedAt: '' })
    expect(journalStreak({ [addDays(T, -1)]: e('a'), [addDays(T, -2)]: e('b'), [addDays(T, -3)]: e('') }, T)).toBe(2)
  })
})

describe('Zusammenhänge', () => {
  it('erkennt bessere Stimmung und mehr Lernzeit an Tagen mit Sport – aber nur mit genug Daten', () => {
    const dates = back(20).slice(1)
    const sport = dates.filter((_, i) => i % 2 === 0)
    const days = Object.fromEntries(dates.map((d) => [d, { mood: sport.includes(d) ? 4 : 3, sleep: 7 }]))
    const studyByDay = new Map(dates.map((d) => [d, sport.includes(d) ? 90 : 40]))
    const res = findInsights({ habits: [H({ createdAt: '2026-01-01' })], log: logFor(sport), days, studyByDay }, T)
    expect(res.map((r) => r.id).sort()).toEqual(['mood-h', 'study-h'])
    expect(res.find((r) => r.id === 'study-h')!.text).toContain('länger (90 statt 40 Minuten)')

    const few = findInsights({ habits: [H({ createdAt: '2026-01-01' })], log: logFor(sport.slice(0, 2)), days, studyByDay }, T)
    expect(few.some((r) => r.id === 'mood-h')).toBe(false)
  })

  it('Schlaf und Stimmung', () => {
    const dates = back(15).slice(1)
    const days = Object.fromEntries(dates.map((d, i) => [d, { sleep: i % 2 ? 8 : 6, mood: i % 2 ? 4 : 2 }]))
    const res = findInsights({ habits: [], log: {}, days, studyByDay: new Map() }, T)
    expect(res[0].id).toBe('sleep-mood')
    expect(res[0].text).toContain('Je mehr du schläfst')
  })
})

describe('Notizen', () => {
  it('Verweise, Tags und Rückverweise', () => {
    expect(extractLinks('Siehe [[Mottowoche]] und [[mottowoche]] sowie [[Abiball Ideen]]')).toEqual(['Mottowoche', 'Abiball Ideen'])
    expect(extractTags('Idee #Konzert für #abi, kein#tag')).toEqual(['konzert', 'abi'])
    const n = (id: string, title: string, body = '') => ({ id, title, body, tags: [], pinned: false, inbox: false, createdAt: '', updatedAt: '' })
    const notes = [n('1', 'Mottowoche'), n('2', 'Plan', 'Zu [[Mottowoche]]'), n('3', 'Anderes', 'nichts')]
    expect(backlinks(notes, notes[0]).map((x) => x.id)).toEqual(['2'])
  })
})
