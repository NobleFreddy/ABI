import { describe, expect, it } from 'vitest'
import { defaultSchule, type Lesson } from '../store/schule'
import { currentLesson, excuseDeadline, freeWindows, lessonsOn, missedBySubject, missedLessons, nextLessonDate, weekType, type TimetableCtx } from './schule'

const L = (day: number, period: number, subjectId: string, span = 1, week: Lesson['week'] = 'all'): Lesson => ({ id: `${day}-${period}-${week}`, day, period, span, subjectId, room: '', week })

function ctx(lessons: Lesson[], ab = false): TimetableCtx {
  const d = defaultSchule()
  return { lessons, periods: d.periods, holidays: d.holidays, settings: { ...d.settings, abWeeks: ab, aWeekRef: '2026-12-07' } }
}

describe('Stundenplan', () => {
  // Mi 16.12.2026; Weihnachtsferien 23.12.–06.01.
  const plan = ctx([L(3, 1, 'mathe', 2), L(3, 3, 'latein'), L(4, 5, 'mathe'), L(1, 1, 'geo', 2, 'A'), L(1, 1, 'bio', 2, 'B')], true)

  it('liefert die Stunden eines Tages mit Uhrzeiten (Doppelstunde bis Ende der 2. Stunde)', () => {
    const s = lessonsOn('2026-12-16', plan)
    expect(s.map((x) => [x.subjectId, x.start, x.end])).toEqual([
      ['mathe', '07:55', '09:30'],
      ['latein', '09:50', '10:35'],
    ])
  })

  it('A/B-Wochen wechseln wöchentlich ab der Referenzwoche', () => {
    expect(weekType('2026-12-07', plan.settings)).toBe('A')
    expect(weekType('2026-12-16', plan.settings)).toBe('B')
    expect(weekType('2026-12-21', plan.settings)).toBe('A')
    expect(lessonsOn('2026-12-14', plan).map((x) => x.subjectId)).toEqual(['bio'])
    expect(lessonsOn('2026-12-21', plan).map((x) => x.subjectId)).toEqual(['geo'])
  })

  it('in den Ferien und am Wochenende gibt es keinen Unterricht', () => {
    expect(lessonsOn('2026-12-23', plan)).toEqual([])
    expect(lessonsOn('2026-12-19', plan)).toEqual([])
  })

  it('nächste Stunde eines Fachs überspringt die Ferien', () => {
    expect(nextLessonDate('mathe', '2026-12-16', plan)).toBe('2026-12-17')
    expect(nextLessonDate('latein', '2026-12-16', plan)).toBe('2027-01-13')
  })

  it('erkennt die laufende und die nächste Stunde', () => {
    const s = lessonsOn('2026-12-16', plan)
    expect(currentLesson(s, '08:50').current?.subjectId).toBe('mathe')
    expect(currentLesson(s, '09:40')).toMatchObject({ current: null, next: { subjectId: 'latein' } })
  })
})

describe('Fehlzeiten', () => {
  const plan = ctx([L(3, 1, 'mathe', 2), L(3, 3, 'latein'), L(4, 5, 'mathe'), L(5, 1, 'geo', 2)])

  it('zählt verpasste Stunden laut Stundenplan (Doppelstunde = 2)', () => {
    const m = missedLessons({ from: '2026-12-16', to: '2026-12-18', periods: [] }, plan)
    expect(m.reduce((s, x) => s + x.count, 0)).toBe(6)
    const by = missedBySubject([{ id: 'a', from: '2026-12-16', to: '2026-12-18', periods: [], reason: '', status: 'unentschuldigt', note: '' }], plan)
    expect(by.get('mathe')).toEqual({ total: 3, unexcused: 3 })
    expect(by.get('geo')?.total).toBe(2)
  })

  it('einzelne Stunden an einem Tag', () => {
    const m = missedLessons({ from: '2026-12-16', to: '2026-12-16', periods: [2, 3] }, plan)
    expect(m).toEqual([
      { date: '2026-12-16', period: 1, subjectId: 'mathe', count: 1 },
      { date: '2026-12-16', period: 3, subjectId: 'latein', count: 1 },
    ])
  })

  it('Frist für die Entschuldigung zählt ab dem nächsten Schultag', () => {
    // krank bis Fr 18.12. → zurück Mo 21.12. → +7 Tage
    expect(excuseDeadline({ to: '2026-12-18' }, plan)).toBe('2026-12-28')
    // krank bis Di 22.12. → Ferien → zurück Do 07.01.2027
    expect(excuseDeadline({ to: '2026-12-22' }, plan)).toBe('2027-01-14')
  })
})

describe('Freie Zeitfenster', () => {
  it('lässt belegte Zeiten und zu kurze Lücken weg', () => {
    expect(
      freeWindows(
        [
          { start: '13:30', end: '15:05' },
          { start: '15:30', end: '16:00' },
          { start: '17:00', end: '19:00' },
        ],
        '14:00',
        '21:00',
        45,
      ),
    ).toEqual([
      { start: '16:00', end: '17:00' },
      { start: '19:00', end: '21:00' },
    ])
  })
})
