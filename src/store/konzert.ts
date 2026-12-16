/**
 * Abikonzert: Programm, Proben mit Anwesenheit, Tickets, Kasse, Material, Live-Modus.
 * Aufgaben liegen zentral (store/core.ts, Bereich „konzert“), Personen in der Stufenliste.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { uid } from './store'

export const KONZERT_KEY = 'kompass-konzert'

export type ActKind = 'band' | 'chor' | 'solo' | 'tanz' | 'sketch' | 'moderation' | 'video' | 'pause' | 'sonstiges'
export type ActStatus = 'idee' | 'probe' | 'fertig'
export type Attendance = 'present' | 'late' | 'excused' | 'absent'

export const ACT_KINDS: Record<ActKind, string> = {
  band: 'Band',
  chor: 'Chor',
  solo: 'Solo',
  tanz: 'Tanz',
  sketch: 'Sketch',
  moderation: 'Moderation',
  video: 'Video/Einspieler',
  pause: 'Pause',
  sonstiges: 'Sonstiges',
}

export const ACT_STATUS: Record<ActStatus, string> = { idee: 'Idee', probe: 'In Probe', fertig: 'Bühnenreif' }

export const ATTENDANCE: Record<Attendance, { label: string; short: string }> = {
  present: { label: 'Anwesend', short: 'da' },
  late: { label: 'Verspätet', short: 'spät' },
  excused: { label: 'Entschuldigt', short: 'ent.' },
  absent: { label: 'Fehlt', short: 'fehlt' },
}

export const TASK_CATEGORIES = ['Orga', 'Programm', 'Technik', 'Deko', 'Werbung', 'Tickets', 'Catering', 'Finanzen']
export const MATERIAL_CATEGORIES = ['Ton', 'Licht', 'Bühne', 'Instrumente', 'Deko', 'Catering', 'Sonstiges']
export const TXN_CATEGORIES = ['Tickets', 'Spenden', 'Catering', 'Technik', 'Deko', 'Werbung', 'Miete', 'Sonstiges']

export interface KonzertInfo {
  title: string
  date: string | null
  startTime: string
  location: string
  ticketPrice: number | null
  capacity: number | null
  budget: number | null
}

export interface Act {
  id: string
  title: string
  kind: ActKind
  performers: string[]
  durationMin: number
  changeoverMin: number
  tech: string
  status: ActStatus
  notes: string
}

export interface Rehearsal {
  id: string
  title: string
  date: string
  start: string
  end: string
  location: string
  actIds: string[]
  personIds: string[]
  attendance: Record<string, Attendance>
  notes: string
}

export interface TicketSale {
  id: string
  personId: string | null
  buyer: string
  count: number
  price: number
  paid: boolean
  date: string
}

export interface Txn {
  id: string
  date: string
  title: string
  /** positiv = Einnahme, negativ = Ausgabe */
  amount: number
  category: string
  note: string
}

export interface MaterialItem {
  id: string
  name: string
  category: string
  qty: number
  status: 'fehlt' | 'organisiert' | 'da'
  personId: string | null
  source: string
  returned: boolean
  note: string
}

export interface LiveState {
  running: boolean
  index: number
  startedAt: number | null
  actStartedAt: number | null
}

export interface KonzertData {
  info: KonzertInfo
  acts: Act[]
  rehearsals: Rehearsal[]
  tickets: TicketSale[]
  txns: Txn[]
  material: MaterialItem[]
  live: LiveState
}

export const defaultKonzert = (): KonzertData => ({
  info: { title: 'Abikonzert', date: null, startTime: '19:00', location: '', ticketPrice: null, capacity: null, budget: null },
  acts: [],
  rehearsals: [],
  tickets: [],
  txns: [],
  material: [],
  live: { running: false, index: 0, startedAt: null, actStartedAt: null },
})

export function normalizeKonzert(raw: Partial<KonzertData>): KonzertData {
  const d = defaultKonzert()
  return {
    info: { ...d.info, ...(raw.info ?? {}) },
    acts: (raw.acts ?? []).map(
      (a) => ({ performers: [], durationMin: 4, changeoverMin: 2, tech: '', status: 'idee', notes: '', ...(a as Partial<Act>) }) as Act,
    ),
    rehearsals: (raw.rehearsals ?? []).map(
      (r) => ({ actIds: [], personIds: [], attendance: {}, notes: '', title: 'Probe', end: '', location: '', ...(r as Partial<Rehearsal>) }) as Rehearsal,
    ),
    tickets: raw.tickets ?? [],
    txns: raw.txns ?? [],
    material: raw.material ?? [],
    live: { ...d.live, ...(raw.live ?? {}) },
  }
}

export const pickKonzert = (s: KonzertData): KonzertData => ({
  info: s.info,
  acts: s.acts,
  rehearsals: s.rehearsals,
  tickets: s.tickets,
  txns: s.txns,
  material: s.material,
  live: s.live,
})

interface KonzertActions {
  setInfo: (patch: Partial<KonzertInfo>) => void
  addAct: (a: Partial<Act> & Pick<Act, 'title'>) => string
  updateAct: (id: string, patch: Partial<Act>) => void
  moveAct: (id: string, toIndex: number) => void
  removeAct: (id: string) => void
  addRehearsal: (r: Partial<Rehearsal> & Pick<Rehearsal, 'date'>) => string
  updateRehearsal: (id: string, patch: Partial<Rehearsal>) => void
  setAttendance: (rehearsalId: string, personId: string, value: Attendance | null) => void
  removeRehearsal: (id: string) => void
  addTicket: (t: Omit<TicketSale, 'id'>) => void
  updateTicket: (id: string, patch: Partial<TicketSale>) => void
  removeTicket: (id: string) => void
  addTxn: (t: Omit<Txn, 'id'>) => void
  updateTxn: (id: string, patch: Partial<Txn>) => void
  removeTxn: (id: string) => void
  addMaterial: (m: Partial<MaterialItem> & Pick<MaterialItem, 'name'>) => void
  updateMaterial: (id: string, patch: Partial<MaterialItem>) => void
  removeMaterial: (id: string) => void
  setLive: (patch: Partial<LiveState>) => void
  replaceAll: (d: KonzertData) => void
  resetAll: () => void
}

export const useKonzert = create<KonzertData & KonzertActions>()(
  persist(
    (set) => ({
      ...defaultKonzert(),
      setInfo: (patch) => set((s) => ({ info: { ...s.info, ...patch } })),
      addAct: (a) => {
        const id = uid()
        set((s) => ({
          acts: [
            ...s.acts,
            { kind: 'band', performers: [], durationMin: 4, changeoverMin: 2, tech: '', status: 'idee', notes: '', ...a, id },
          ],
        }))
        return id
      },
      updateAct: (id, patch) => set((s) => ({ acts: s.acts.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      moveAct: (id, toIndex) =>
        set((s) => {
          const from = s.acts.findIndex((a) => a.id === id)
          if (from < 0) return {}
          const arr = [...s.acts]
          const [item] = arr.splice(from, 1)
          arr.splice(Math.max(0, Math.min(arr.length, toIndex)), 0, item)
          return { acts: arr }
        }),
      removeAct: (id) =>
        set((s) => ({
          acts: s.acts.filter((a) => a.id !== id),
          rehearsals: s.rehearsals.map((r) => ({ ...r, actIds: r.actIds.filter((x) => x !== id) })),
        })),
      addRehearsal: (r) => {
        const id = uid()
        set((s) => ({
          rehearsals: [
            ...s.rehearsals,
            { title: 'Probe', start: '17:00', end: '', location: '', actIds: [], personIds: [], attendance: {}, notes: '', ...r, id },
          ],
        }))
        return id
      },
      updateRehearsal: (id, patch) =>
        set((s) => ({ rehearsals: s.rehearsals.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      setAttendance: (rehearsalId, personId, value) =>
        set((s) => ({
          rehearsals: s.rehearsals.map((r) => {
            if (r.id !== rehearsalId) return r
            const att = { ...r.attendance }
            if (value == null) delete att[personId]
            else att[personId] = value
            return { ...r, attendance: att }
          }),
        })),
      removeRehearsal: (id) => set((s) => ({ rehearsals: s.rehearsals.filter((r) => r.id !== id) })),
      addTicket: (t) => set((s) => ({ tickets: [...s.tickets, { ...t, id: uid() }] })),
      updateTicket: (id, patch) => set((s) => ({ tickets: s.tickets.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      removeTicket: (id) => set((s) => ({ tickets: s.tickets.filter((t) => t.id !== id) })),
      addTxn: (t) => set((s) => ({ txns: [...s.txns, { ...t, id: uid() }] })),
      updateTxn: (id, patch) => set((s) => ({ txns: s.txns.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      removeTxn: (id) => set((s) => ({ txns: s.txns.filter((t) => t.id !== id) })),
      addMaterial: (m) =>
        set((s) => ({
          material: [
            ...s.material,
            { category: 'Sonstiges', qty: 1, status: 'fehlt', personId: null, source: '', returned: false, note: '', ...m, id: uid() },
          ],
        })),
      updateMaterial: (id, patch) =>
        set((s) => ({ material: s.material.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      removeMaterial: (id) => set((s) => ({ material: s.material.filter((m) => m.id !== id) })),
      setLive: (patch) => set((s) => ({ live: { ...s.live, ...patch } })),
      replaceAll: (d) => set(normalizeKonzert(d)),
      resetAll: () => set(defaultKonzert()),
    }),
    {
      name: KONZERT_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickKonzert(s),
      merge: (persisted, current) => ({ ...current, ...normalizeKonzert((persisted ?? {}) as Partial<KonzertData>) }),
    },
  ),
)

