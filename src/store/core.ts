/**
 * Zentrale Aufgaben und Termine für alle Bereiche (Abi, Abikonzert, Schule, Privat …).
 * Eigener Speicher-Schlüssel – die Abi-Daten bleiben unverändert in ihrem eigenen Speicher.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AreaId } from '../lib/areas'
import { todayISO } from '../lib/dates'
import type { SubjectId } from '../content/types'
import { uid } from './store'

export const CORE_KEY = 'kompass-core'

export type TaskStatus = 'todo' | 'doing' | 'done'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  area: AreaId
  status: TaskStatus
  priority: 1 | 2 | 3
  due?: string
  /** z. B. Technik, Deko, Werbung (Abikonzert) */
  category?: string
  /** Person aus der Stufenliste */
  assigneeId?: string | null
  subjectId?: SubjectId | null
  /** Schulfach aus dem Stundenplan */
  courseId?: string | null
  /** gehört zur Vorbereitung dieses Termins (z. B. Klausur) */
  eventId?: string | null
  notes?: string
  subtasks?: Subtask[]
  createdAt: string
  doneAt?: string
}

export type EventType = 'klausur' | 'abgabe' | 'vorabi' | 'termin' | 'sonstiges'

export interface CalEvent {
  id: string
  title: string
  date: string
  time?: string
  endTime?: string
  area: AreaId
  type: EventType
  location?: string
  subjectId?: SubjectId | null
  /** Schulfach aus dem Stundenplan */
  courseId?: string | null
  /** Ergebnis in Punkten (0–15), z. B. bei Klausuren */
  result?: number | null
  notes?: string
}

export interface CoreData {
  meta: { createdAt: string; migratedFromAbi: boolean; schema: number }
  tasks: Task[]
  events: CalEvent[]
}

export const defaultCore = (): CoreData => ({
  meta: { createdAt: new Date().toISOString(), migratedFromAbi: false, schema: 1 },
  tasks: [],
  events: [],
})

export function normalizeCore(raw: Partial<CoreData>): CoreData {
  const d = defaultCore()
  return {
    meta: { ...d.meta, ...(raw.meta ?? {}) },
    tasks: (raw.tasks ?? []).map((t) => ({ status: 'todo', priority: 2, ...(t as Partial<Task>) }) as Task),
    events: raw.events ?? [],
  }
}

export const pickCore = (s: CoreData): CoreData => ({ meta: s.meta, tasks: s.tasks, events: s.events })

interface CoreActions {
  addTask: (t: Partial<Task> & Pick<Task, 'title' | 'area'>) => string
  updateTask: (id: string, patch: Partial<Task>) => void
  setTaskStatus: (id: string, status: TaskStatus) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  addEvent: (e: Omit<CalEvent, 'id'>) => string
  updateEvent: (id: string, patch: Partial<CalEvent>) => void
  removeEvent: (id: string) => void
  markMigrated: () => void
  replaceAll: (d: CoreData) => void
  resetAll: () => void
}

export const useCore = create<CoreData & CoreActions>()(
  persist(
    (set) => ({
      ...defaultCore(),
      addTask: (t) => {
        const id = uid()
        set((s) => ({
          tasks: [...s.tasks, { status: 'todo', priority: 2, createdAt: todayISO(), ...t, id }],
        }))
        return id
      },
      updateTask: (id, patch) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      setTaskStatus: (id, status) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, status, doneAt: status === 'done' ? todayISO() : undefined } : t,
          ),
        })),
      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? { ...t, status: t.status === 'done' ? 'todo' : 'done', doneAt: t.status === 'done' ? undefined : todayISO() }
              : t,
          ),
        })),
      removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
      addEvent: (e) => {
        const id = uid()
        set((s) => ({ events: [...s.events, { ...e, id }] }))
        return id
      },
      updateEvent: (id, patch) => set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
      removeEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
      markMigrated: () => set((s) => ({ meta: { ...s.meta, migratedFromAbi: true } })),
      replaceAll: (d) => set(normalizeCore(d)),
      resetAll: () => set(defaultCore()),
    }),
    {
      name: CORE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickCore(s),
      merge: (persisted, current) => ({ ...current, ...normalizeCore((persisted ?? {}) as Partial<CoreData>) }),
    },
  ),
)
