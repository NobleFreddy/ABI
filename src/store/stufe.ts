/**
 * Stufenliste: gemeinsame Personen-Datenbank für Abikonzert und andere Stufen-Projekte.
 * Jede Person hat Standardfelder und frei definierbare Zusatzfelder.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { todayISO } from '../lib/dates'
import { uid } from './store'

export const STUFE_KEY = 'kompass-stufe'

export type FieldType = 'text' | 'number' | 'checkbox' | 'select' | 'date'
export type FieldValue = string | number | boolean | null

export interface CustomField {
  id: string
  name: string
  type: FieldType
  options: string[]
}

export interface Person {
  id: string
  name: string
  tags: string[]
  instrument: string
  contact: string
  notes: string
  fields: Record<string, FieldValue>
  createdAt: string
}

export interface StufeData {
  people: Person[]
  fields: CustomField[]
}

export const TAG_SUGGESTIONS = ['Band', 'Chor', 'Solo', 'Tanz', 'Technik', 'Moderation', 'Orga', 'Deko', 'Werbung', 'Catering']

export const FIELD_SUGGESTIONS: Omit<CustomField, 'id'>[] = [
  { name: 'Pulli-Größe', type: 'select', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  { name: 'Bezahlt', type: 'checkbox', options: [] },
  { name: 'Geburtstag', type: 'date', options: [] },
  { name: 'Allergien', type: 'text', options: [] },
  { name: 'Tickets (Wunsch)', type: 'number', options: [] },
]

export const defaultStufe = (): StufeData => ({ people: [], fields: [] })

export function normalizeStufe(raw: Partial<StufeData>): StufeData {
  return {
    people: (raw.people ?? []).map(
      (p) => ({ tags: [], instrument: '', contact: '', notes: '', fields: {}, createdAt: todayISO(), ...(p as Partial<Person>) }) as Person,
    ),
    fields: (raw.fields ?? []).map((f) => ({ options: [], ...(f as Partial<CustomField>) }) as CustomField),
  }
}

export const pickStufe = (s: StufeData): StufeData => ({ people: s.people, fields: s.fields })

const newPerson = (name: string): Person => ({
  id: uid(),
  name: name.trim(),
  tags: [],
  instrument: '',
  contact: '',
  notes: '',
  fields: {},
  createdAt: todayISO(),
})

interface StufeActions {
  addPerson: (name: string) => string
  addPeople: (names: string[]) => number
  updatePerson: (id: string, patch: Partial<Person>) => void
  setFieldValue: (personId: string, fieldId: string, value: FieldValue) => void
  removePerson: (id: string) => void
  addField: (f: Omit<CustomField, 'id'>) => string
  updateField: (id: string, patch: Partial<CustomField>) => void
  removeField: (id: string) => void
  replaceAll: (d: StufeData) => void
  resetAll: () => void
}

export const useStufe = create<StufeData & StufeActions>()(
  persist(
    (set, get) => ({
      ...defaultStufe(),
      addPerson: (name) => {
        const p = newPerson(name)
        set((s) => ({ people: [...s.people, p] }))
        return p.id
      },
      addPeople: (names) => {
        const existing = new Set(get().people.map((p) => p.name.toLowerCase()))
        const fresh = names
          .map((n) => n.trim())
          .filter((n) => n && !existing.has(n.toLowerCase()))
          .filter((n, i, arr) => arr.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i)
          .map(newPerson)
        set((s) => ({ people: [...s.people, ...fresh] }))
        return fresh.length
      },
      updatePerson: (id, patch) => set((s) => ({ people: s.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      setFieldValue: (personId, fieldId, value) =>
        set((s) => ({
          people: s.people.map((p) => (p.id === personId ? { ...p, fields: { ...p.fields, [fieldId]: value } } : p)),
        })),
      removePerson: (id) => set((s) => ({ people: s.people.filter((p) => p.id !== id) })),
      addField: (f) => {
        const id = uid()
        set((s) => ({ fields: [...s.fields, { ...f, id }] }))
        return id
      },
      updateField: (id, patch) => set((s) => ({ fields: s.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
      removeField: (id) =>
        set((s) => ({
          fields: s.fields.filter((f) => f.id !== id),
          people: s.people.map((p) => {
            const next = { ...p.fields }
            delete next[id]
            return { ...p, fields: next }
          }),
        })),
      replaceAll: (d) => set(normalizeStufe(d)),
      resetAll: () => set(defaultStufe()),
    }),
    {
      name: STUFE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pickStufe(s),
      merge: (persisted, current) => ({ ...current, ...normalizeStufe((persisted ?? {}) as Partial<StufeData>) }),
    },
  ),
)

export const personName = (people: Person[], id: string | null | undefined) =>
  (id && people.find((p) => p.id === id)?.name) || '—'
