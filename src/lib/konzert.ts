/** Berechnungen fürs Abikonzert: Ablaufplan, Anwesenheit, Warnungen, Kasse. */
import type { Act, Attendance, MaterialItem, Rehearsal, TicketSale, Txn } from '../store/konzert'

// ---------------------------------------------------------------- Ablaufplan

export interface RunItem {
  act: Act
  start: string
  end: string
  /** Minuten ab Konzertbeginn */
  offset: number
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
export const fmtTime = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Startzeiten aller Programmpunkte. Umbauzeit wird nach jedem Punkt (außer dem letzten) addiert. */
export function runOfShow(acts: Act[], startTime: string) {
  const base = toMin(startTime || '19:00')
  let t = 0
  const items: RunItem[] = acts.map((act, i) => {
    const start = t
    const end = t + act.durationMin
    t = end + (i < acts.length - 1 ? act.changeoverMin : 0)
    return { act, start: fmtTime(base + start), end: fmtTime(base + end), offset: start }
  })
  const playMin = acts.reduce((s, a) => s + a.durationMin, 0)
  return { items, totalMin: t, playMin, changeoverMin: t - playMin, endTime: fmtTime(base + t) }
}

// ---------------------------------------------------------------- Anwesenheit

export interface PersonAttendance {
  personId: string
  recorded: number
  present: number
  late: number
  excused: number
  absent: number
  /** (anwesend + verspätet) / erfasst, null = noch nichts erfasst */
  rate: number | null
}

export function attendanceByPerson(rehearsals: Rehearsal[]): Map<string, PersonAttendance> {
  const map = new Map<string, PersonAttendance>()
  for (const r of rehearsals) {
    for (const [pid, a] of Object.entries(r.attendance)) {
      const s = map.get(pid) ?? { personId: pid, recorded: 0, present: 0, late: 0, excused: 0, absent: 0, rate: null }
      s.recorded++
      s[a as Attendance === 'present' ? 'present' : a === 'late' ? 'late' : a === 'excused' ? 'excused' : 'absent']++
      map.set(pid, s)
    }
  }
  for (const s of map.values()) s.rate = s.recorded ? (s.present + s.late) / s.recorded : null
  return map
}

/** Wer zur Probe eingeladen ist: explizit gewählte Personen plus alle Mitwirkenden der geprobten Nummern. */
export function invitedPeople(r: Rehearsal, acts: Act[]): string[] {
  const set = new Set(r.personIds)
  for (const id of r.actIds) acts.find((a) => a.id === id)?.performers.forEach((p) => set.add(p))
  return [...set]
}

export interface ActRisk {
  act: Act
  rehearsed: number
  /** Mitwirkende, die bei mindestens 2 Proben dieser Nummer gefehlt haben (oder bei mehr als der Hälfte) */
  missing: { personId: string; missed: number; of: number }[]
}

/** Nummern, bei denen Mitwirkende auffällig oft fehlen. */
export function actRisks(acts: Act[], rehearsals: Rehearsal[]): ActRisk[] {
  const out: ActRisk[] = []
  for (const act of acts) {
    const rs = rehearsals.filter((r) => r.actIds.includes(act.id))
    const missing: ActRisk['missing'] = []
    for (const pid of act.performers) {
      const rec = rs.filter((r) => r.attendance[pid])
      const missed = rec.filter((r) => r.attendance[pid] === 'absent' || r.attendance[pid] === 'excused').length
      if (rec.length > 0 && (missed >= 2 || missed / rec.length > 0.5)) missing.push({ personId: pid, missed, of: rec.length })
    }
    if (missing.length) out.push({ act, rehearsed: rs.length, missing })
  }
  return out
}

// ---------------------------------------------------------------- Kasse

export function cashSummary(tickets: TicketSale[], txns: Txn[]) {
  const ticketCount = tickets.reduce((s, t) => s + t.count, 0)
  const ticketPaidCount = tickets.filter((t) => t.paid).reduce((s, t) => s + t.count, 0)
  const ticketIncome = tickets.filter((t) => t.paid).reduce((s, t) => s + t.count * t.price, 0)
  const ticketOpen = tickets.filter((t) => !t.paid).reduce((s, t) => s + t.count * t.price, 0)
  const income = txns.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
  const expenses = txns.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)
  return {
    ticketCount,
    ticketPaidCount,
    ticketIncome,
    ticketOpen,
    income: income + ticketIncome,
    expenses,
    balance: income + ticketIncome - expenses,
  }
}

/** Ticketverkauf pro Verkäufer:in */
export function salesBySeller(tickets: TicketSale[]) {
  const m = new Map<string, { count: number; paid: number; open: number }>()
  for (const t of tickets) {
    const k = t.personId ?? '—'
    const s = m.get(k) ?? { count: 0, paid: 0, open: 0 }
    s.count += t.count
    if (t.paid) s.paid += t.count * t.price
    else s.open += t.count * t.price
    m.set(k, s)
  }
  return m
}

export function materialSummary(items: MaterialItem[]) {
  return {
    total: items.length,
    missing: items.filter((i) => i.status === 'fehlt').length,
    ready: items.filter((i) => i.status === 'da').length,
    toReturn: items.filter((i) => i.source && !i.returned).length,
  }
}

export const euro = (x: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(x)
