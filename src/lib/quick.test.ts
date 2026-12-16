import { describe, expect, it } from 'vitest'
import { parseQuick } from './quick'

// 16.12.2026 ist ein Mittwoch
const T = '2026-12-16'

describe('Schnellerfassung', () => {
  it('erkennt Proben mit Wochentag, Uhrzeit und Ort', () => {
    const p = parseQuick('Probe Fr 17 Uhr @Aula', T)
    expect(p).toMatchObject({ kind: 'rehearsal', area: 'konzert', date: '2026-12-18', time: '17:00', location: 'Aula', title: 'Probe' })
  })

  it('Aufgabe mit #bereich, „morgen“ und Priorität', () => {
    const p = parseQuick('Mathe Altklausur rechnen morgen #abi !', T)
    expect(p).toMatchObject({ kind: 'task', area: 'abi', date: '2026-12-17', time: null, priority: 1, title: 'Mathe Altklausur rechnen' })
  })

  it('Termin mit Datum und Uhrzeit', () => {
    const p = parseQuick('Zahnarzt 23.12. 9:30', T)
    expect(p).toMatchObject({ kind: 'event', date: '2026-12-23', time: '09:30', area: 'privat', title: 'Zahnarzt' })
  })

  it('Datum ohne Jahr in der Vergangenheit → nächstes Jahr', () => {
    expect(parseQuick('Abiball 3.7.', T).date).toBe('2027-07-03')
    expect(parseQuick('Vorabi 12.01.2027', T).date).toBe('2027-01-12')
  })

  it('gleicher Wochentag meint die nächste Woche, „in 2 Wochen“ zählt weiter', () => {
    expect(parseQuick('Treffen Mittwoch', T).date).toBe('2026-12-23')
    expect(parseQuick('Bericht abgeben in 2 wochen', T).date).toBe('2026-12-30')
    expect(parseQuick('Anruf übermorgen um 15', T)).toMatchObject({ date: '2026-12-18', time: '15:00', title: 'Anruf' })
  })

  it('ohne Datum bleibt es eine Aufgabe ohne Fälligkeit', () => {
    expect(parseQuick('Plakate entwerfen #konzert', T)).toMatchObject({ kind: 'task', area: 'konzert', date: null, title: 'Plakate entwerfen' })
  })

  it('die Beispiele aus der README stimmen', () => {
    expect(parseQuick('Plakate drucken morgen #konzert !', T)).toMatchObject({ kind: 'task', area: 'konzert', date: '2026-12-17', priority: 1, title: 'Plakate drucken' })
    expect(parseQuick('Zahnarzt 12.01. 15:30', T)).toMatchObject({ kind: 'event', date: '2027-01-12', time: '15:30', title: 'Zahnarzt' })
    expect(parseQuick('Vokabeln in 3 Tagen #abi', T)).toMatchObject({ kind: 'task', area: 'abi', date: '2026-12-19', title: 'Vokabeln' })
  })
})
