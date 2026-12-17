import { describe, expect, it } from 'vitest'
import { planArea, type AreaSituation } from './syncplan'
import { sameData, stableStringify } from './stable'

const T1 = '2026-12-17T10:00:00.000Z'
const T2 = '2026-12-17T11:00:00.000Z'

const sit = (o: Partial<AreaSituation>): AreaSituation => ({
  known: false,
  syncedAt: null,
  dirty: false,
  localPresent: false,
  cloud: null,
  local: { a: 1 },
  ...o,
})

describe('stableStringify', () => {
  it('ignoriert die Reihenfolge der Schlüssel (jsonb sortiert um)', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { y: 1, x: 2 }] } })).toBe(stableStringify({ a: { c: [3, { x: 2, y: 1 }], d: 2 }, b: 1 }))
    expect(sameData({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(sameData({ a: [1, 2] }, { a: [2, 1] })).toBe(false)
  })
})

describe('planArea – erstes Mal auf diesem Gerät', () => {
  it('leeres Gerät übernimmt die Cloud', () => {
    expect(planArea(sit({ cloud: { updatedAt: T1, data: { a: 2 } } }))).toBe('download')
  })
  it('Gerät mit Daten und ohne Cloud-Stand lädt hoch', () => {
    expect(planArea(sit({ localPresent: true }))).toBe('upload')
  })
  it('leeres Gerät ohne Cloud-Stand tut nichts', () => {
    expect(planArea(sit({}))).toBe('none')
  })
  it('gleiche Daten lokal und in der Cloud: einfach als abgeglichen merken', () => {
    expect(planArea(sit({ localPresent: true, cloud: { updatedAt: T1, data: { a: 1 } } }))).toBe('synced')
  })
  it('unterschiedliche Daten: Konflikt, nichts wird überschrieben', () => {
    expect(planArea(sit({ localPresent: true, cloud: { updatedAt: T1, data: { a: 2 } } }))).toBe('conflict')
  })
})

describe('planArea – Gerät kennt den Bereich schon', () => {
  const known = { known: true, localPresent: true, syncedAt: T1 }
  it('nichts geändert → nichts tun', () => {
    expect(planArea(sit({ ...known, cloud: { updatedAt: T1 } }))).toBe('none')
  })
  it('lokal geändert → hochladen', () => {
    expect(planArea(sit({ ...known, dirty: true, cloud: { updatedAt: T1 } }))).toBe('upload')
  })
  it('anderes Gerät war schneller → herunterladen', () => {
    expect(planArea(sit({ ...known, cloud: { updatedAt: T2, data: { a: 2 } } }))).toBe('download')
  })
  it('beide geändert, Inhalt verschieden → Konflikt', () => {
    expect(planArea(sit({ ...known, dirty: true, cloud: { updatedAt: T2, data: { a: 2 } } }))).toBe('conflict')
  })
  it('beide geändert, aber gleicher Inhalt → abgeglichen', () => {
    expect(planArea(sit({ ...known, dirty: true, cloud: { updatedAt: T2, data: { a: 1 } } }))).toBe('synced')
  })
  it('Cloud-Dokument fehlt (z. B. gelöscht) → erneut hochladen', () => {
    expect(planArea(sit({ ...known }))).toBe('upload')
  })
  it('noch nie Daten gehabt, Cloud leer → nichts', () => {
    expect(planArea(sit({ known: true }))).toBe('none')
  })
})
