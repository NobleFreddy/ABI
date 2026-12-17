import { describe, expect, it } from 'vitest'
import { buildPersonal, buildShared, type MaterialPayload, type MeinPayload, type MeineAufgabenPayload, type ProbenPayload, type ProgrammPayload, type SourceData, type TeamPayload } from './share'
import type { Task } from '../store/core'
import type { Person } from '../store/stufe'

const person = (id: string, name: string): Person =>
  ({ id, name, tags: [], instrument: '', contact: 'geheim@example.invalid', notes: 'private Notiz', fields: { allergie: 'Nüsse' }, createdAt: '' }) as unknown as Person

const task = (id: string, o: Partial<Task>): Task => ({ id, title: id, area: 'konzert', status: 'todo', priority: 2, createdAt: '', notes: 'intern', ...o })

const src: SourceData = {
  konzert: {
    info: { title: 'Abikonzert', date: '2027-03-20', startTime: '19:00', location: 'Aula', ticketPrice: 8, capacity: 300, budget: 500 },
    acts: [
      { id: 'a1', title: 'Band', kind: 'band', performers: ['p1', 'p2'], durationMin: 10, changeoverMin: 5, tech: '2 Mikros', status: 'probe', notes: 'geheim' },
      { id: 'a2', title: 'Chor', kind: 'chor', performers: ['p3'], durationMin: 8, changeoverMin: 0, tech: '', status: 'fertig', notes: '' },
    ],
    rehearsals: [
      { id: 'r2', title: 'Probe 2', date: '2027-01-10', start: '18:00', end: '20:00', location: 'Aula', actIds: ['a2'], personIds: [], attendance: {}, notes: 'Protokoll' },
      { id: 'r1', title: 'Probe 1', date: '2027-01-03', start: '18:00', end: '20:00', location: 'Aula', actIds: ['a1'], personIds: [], attendance: { p1: 'present', p2: 'absent' }, notes: '' },
    ],
    material: [{ id: 'm1', name: 'Mikro', category: 'Ton', qty: 2, status: 'fehlt', personId: 'p2', source: 'Schule', returned: false, note: 'privat' }],
  },
  tasks: [
    task('t1', { title: 'Plakat', assigneeId: 'p1', due: '2027-02-01' }),
    task('t2', { title: 'Mikros leihen', assigneeId: 'p2' }),
    task('t3', { title: 'Abi lernen', area: 'abi', assigneeId: 'p1' }),
  ],
  people: [person('p1', 'Anna'), person('p2', 'Ben'), person('p3', 'Cem')],
}

describe('buildShared', () => {
  const s = buildShared(src)
  it('Programm: Uhrzeiten und Namen, keine internen Notizen', () => {
    const p = s['konzert.programm'] as ProgrammPayload
    expect(p.items.map((i) => [i.title, i.start, i.end])).toEqual([
      ['Band', '19:00', '19:10'],
      ['Chor', '19:15', '19:23'],
    ])
    expect(p.items[0].performers).toEqual(['Anna', 'Ben'])
    expect(JSON.stringify(p)).not.toContain('geheim')
  })
  it('Proben: sortiert, mit Nummern, ohne Anwesenheit und Protokoll', () => {
    const p = s['konzert.proben'] as ProbenPayload
    expect(p.rehearsals.map((r) => r.id)).toEqual(['r1', 'r2'])
    expect(p.rehearsals[0].acts).toEqual(['Band'])
    expect(JSON.stringify(p)).not.toMatch(/absent|present|Protokoll/)
  })
  it('Team: nur Konzert-Aufgaben, mit Namen, ohne Notizen', () => {
    const t = s['konzert.team'] as TeamPayload
    expect(t.tasks.map((x) => [x.title, x.assignee])).toEqual([
      ['Plakat', 'Anna'],
      ['Mikros leihen', 'Ben'],
    ])
    expect(JSON.stringify(t)).not.toContain('intern')
  })
  it('Material: ohne private Notiz', () => {
    const m = s['konzert.material'] as MaterialPayload
    expect(m.items[0]).toMatchObject({ name: 'Mikro', assignee: 'Ben', status: 'fehlt' })
    expect(JSON.stringify(m)).not.toContain('privat')
  })
  it('Nichts aus der Stufenliste außer Namen (keine Kontakte oder Zusatzfelder)', () => {
    const all = JSON.stringify(s)
    expect(all).not.toContain('example.invalid')
    expect(all).not.toContain('Nüsse')
  })
})

describe('buildPersonal', () => {
  it('eigene Aufgaben nur aus dem Konzert, ohne fremde', () => {
    const p = buildPersonal(src, 'p1')
    expect((p['konzert.aufgaben'] as MeineAufgabenPayload).tasks.map((t) => t.title)).toEqual(['Plakat'])
  })
  it('eigene Proben und Anwesenheit, nicht die der anderen', () => {
    const m = buildPersonal(src, 'p2')['konzert.mein'] as MeinPayload
    expect(m.rehearsals).toEqual([{ id: 'r1', invited: true, attendance: 'absent' }])
    expect(m.rate).toBe(0)
    expect(JSON.stringify(m)).not.toContain('p1')
  })
  it('Person ohne Bezug bekommt leere Listen', () => {
    const p = buildPersonal(src, 'p3')
    expect((p['konzert.aufgaben'] as MeineAufgabenPayload).tasks).toEqual([])
    expect((p['konzert.mein'] as MeinPayload).rehearsals).toEqual([{ id: 'r2', invited: true, attendance: null }])
  })
})
