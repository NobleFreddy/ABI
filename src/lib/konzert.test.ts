import { describe, expect, it } from 'vitest'
import { actRisks, attendanceByPerson, cashSummary, invitedPeople, runOfShow } from './konzert'
import type { Act, Rehearsal } from '../store/konzert'

const act = (id: string, durationMin: number, changeoverMin: number, performers: string[] = []): Act => ({
  id,
  title: id,
  kind: 'band',
  performers,
  durationMin,
  changeoverMin,
  tech: '',
  status: 'probe',
  notes: '',
})

const reh = (id: string, actIds: string[], attendance: Rehearsal['attendance'], personIds: string[] = []): Rehearsal => ({
  id,
  title: 'Probe',
  date: '2026-12-01',
  start: '17:00',
  end: '',
  location: '',
  actIds,
  personIds,
  attendance,
  notes: '',
})

describe('Abikonzert', () => {
  it('Ablaufplan: Startzeiten, Umbau nur zwischen den Nummern, Gesamtdauer', () => {
    const r = runOfShow([act('A', 5, 3), act('B', 10, 2), act('C', 4, 5)], '19:00')
    expect(r.items.map((i) => i.start)).toEqual(['19:00', '19:08', '19:20'])
    expect(r.items[2].end).toBe('19:24')
    expect(r.totalMin).toBe(24)
    expect(r.playMin).toBe(19)
    expect(r.changeoverMin).toBe(5)
    expect(r.endTime).toBe('19:24')
  })

  it('Anwesenheitsquote zählt anwesend und verspätet', () => {
    const m = attendanceByPerson([
      reh('1', [], { anna: 'present', ben: 'absent' }),
      reh('2', [], { anna: 'late', ben: 'excused' }),
      reh('3', [], { anna: 'absent', ben: 'present' }),
    ])
    expect(m.get('anna')).toMatchObject({ recorded: 3, present: 1, late: 1, absent: 1 })
    expect(m.get('anna')!.rate).toBeCloseTo(2 / 3, 5)
    expect(m.get('ben')!.rate).toBeCloseTo(1 / 3, 5)
  })

  it('Eingeladen sind gewählte Personen plus Mitwirkende der Nummern', () => {
    const acts = [act('A', 3, 1, ['anna', 'ben']), act('B', 3, 1, ['cem'])]
    expect(invitedPeople(reh('1', ['A'], {}, ['dora']), acts).sort()).toEqual(['anna', 'ben', 'dora'])
  })

  it('warnt, wenn Mitwirkende einer Nummer oft fehlen', () => {
    const acts = [act('A', 3, 1, ['anna', 'ben'])]
    const risks = actRisks(acts, [
      reh('1', ['A'], { anna: 'present', ben: 'absent' }),
      reh('2', ['A'], { anna: 'present', ben: 'excused' }),
      reh('3', ['A'], { anna: 'absent', ben: 'present' }),
    ])
    expect(risks).toHaveLength(1)
    expect(risks[0].missing).toEqual([{ personId: 'ben', missed: 2, of: 3 }])
  })

  it('Kasse: bezahlte Tickets zählen als Einnahme, offene getrennt', () => {
    const s = cashSummary(
      [
        { id: 't1', personId: 'anna', buyer: '', count: 4, price: 8, paid: true, date: '' },
        { id: 't2', personId: 'ben', buyer: '', count: 2, price: 8, paid: false, date: '' },
      ],
      [
        { id: 'x', date: '', title: 'Spende', amount: 50, category: 'Spenden', note: '' },
        { id: 'y', date: '', title: 'Mikros', amount: -30, category: 'Technik', note: '' },
      ],
    )
    expect(s).toMatchObject({ ticketCount: 6, ticketPaidCount: 4, ticketIncome: 32, ticketOpen: 16, income: 82, expenses: 30, balance: 52 })
  })
})
