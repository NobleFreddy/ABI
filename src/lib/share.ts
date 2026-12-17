/**
 * Was Mitglieder zu sehen bekommen: kleine, gezielt gebaute Auszüge („Freigaben“) aus den
 * Admin-Daten. Nur diese Auszüge landen in kompass_shared(_personal) – nie die ganzen Bereiche.
 * Notizen, Kontaktdaten, Kasse und Anwesenheiten anderer bleiben privat.
 */
import type { Attendance, KonzertData } from '../store/konzert'
import type { Task } from '../store/core'
import type { Person } from '../store/stufe'
import { attendanceByPerson, invitedPeople, runOfShow } from './konzert'
import type { PermissionId } from './permissions'

export interface SharedInfo {
  title: string
  date: string | null
  startTime: string
  location: string
}

export interface ProgrammPayload {
  info: SharedInfo
  items: { id: string; title: string; kind: string; start: string; end: string; durationMin: number; performers: string[]; tech: string; status: string }[]
  endTime: string
  totalMin: number
}

export interface ProbenPayload {
  info: SharedInfo
  rehearsals: { id: string; title: string; date: string; start: string; end: string; location: string; acts: string[] }[]
}

export interface SharedTask {
  id: string
  title: string
  due: string | null
  status: Task['status']
  priority: Task['priority']
  category: string | null
  assignee: string | null
  subtasks: { title: string; done: boolean }[]
}

export interface TeamPayload {
  tasks: SharedTask[]
}

export interface MaterialPayload {
  items: { id: string; name: string; category: string; qty: number; status: 'fehlt' | 'organisiert' | 'da'; assignee: string | null; source: string; returned: boolean }[]
}

export interface MeineAufgabenPayload {
  tasks: SharedTask[]
}

export interface MeinPayload {
  name: string
  rehearsals: { id: string; invited: boolean; attendance: Attendance | null }[]
  recorded: number
  rate: number | null
}

export const SHARED_KEYS = {
  'konzert.programm': 'konzert.programm',
  'konzert.proben': 'konzert.proben',
  'konzert.team': 'konzert.team',
  'konzert.material': 'konzert.material',
} as const satisfies Record<string, PermissionId>

export const PERSONAL_KEYS = {
  'konzert.aufgaben': 'konzert.aufgaben',
  'konzert.mein': 'konzert.proben',
} as const satisfies Record<string, PermissionId>

export type SharedKey = keyof typeof SHARED_KEYS
export type PersonalKey = keyof typeof PERSONAL_KEYS

export interface SourceData {
  konzert: Pick<KonzertData, 'info' | 'acts' | 'rehearsals' | 'material'>
  tasks: Task[]
  people: Person[]
}

const nameOf = (people: Person[], id: string | null | undefined) => (id ? (people.find((p) => p.id === id)?.name ?? null) : null)

function info(k: SourceData['konzert']): SharedInfo {
  return { title: k.info.title, date: k.info.date, startTime: k.info.startTime, location: k.info.location }
}

function sharedTask(t: Task, people: Person[], withAssignee: boolean): SharedTask {
  return {
    id: t.id,
    title: t.title,
    due: t.due ?? null,
    status: t.status,
    priority: t.priority,
    category: t.category ?? null,
    assignee: withAssignee ? nameOf(people, t.assigneeId) : null,
    subtasks: (t.subtasks ?? []).map((s) => ({ title: s.title, done: s.done })),
  }
}

const byDue = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.priority - b.priority

export function buildShared(src: SourceData): Record<SharedKey, unknown> {
  const { konzert: k, people } = src
  const run = runOfShow(k.acts, k.info.startTime)
  const programm: ProgrammPayload = {
    info: info(k),
    items: run.items.map(({ act, start, end }) => ({
      id: act.id,
      title: act.title,
      kind: act.kind,
      start,
      end,
      durationMin: act.durationMin,
      performers: act.performers.map((p) => nameOf(people, p)).filter((n): n is string => !!n),
      tech: act.tech,
      status: act.status,
    })),
    endTime: run.endTime,
    totalMin: run.totalMin,
  }
  const proben: ProbenPayload = {
    info: info(k),
    rehearsals: [...k.rehearsals]
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
      .map((r) => ({
        id: r.id,
        title: r.title,
        date: r.date,
        start: r.start,
        end: r.end,
        location: r.location,
        acts: r.actIds.map((id) => k.acts.find((a) => a.id === id)?.title).filter((t): t is string => !!t),
      })),
  }
  const konzertTasks = src.tasks.filter((t) => t.area === 'konzert')
  const team: TeamPayload = { tasks: [...konzertTasks].sort(byDue).map((t) => sharedTask(t, people, true)) }
  const material: MaterialPayload = {
    items: k.material.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      qty: m.qty,
      status: m.status,
      assignee: nameOf(people, m.personId),
      source: m.source,
      returned: m.returned,
    })),
  }
  return { 'konzert.programm': programm, 'konzert.proben': proben, 'konzert.team': team, 'konzert.material': material }
}

/** Persönliche Auszüge für eine Person aus der Stufenliste. */
export function buildPersonal(src: SourceData, personId: string): Record<PersonalKey, unknown> {
  const { konzert: k, people } = src
  const tasks: MeineAufgabenPayload = {
    tasks: src.tasks
      .filter((t) => t.area === 'konzert' && t.assigneeId === personId)
      .sort(byDue)
      .map((t) => sharedTask(t, people, false)),
  }
  const stats = attendanceByPerson(k.rehearsals).get(personId)
  const mein: MeinPayload = {
    name: nameOf(people, personId) ?? '',
    rehearsals: k.rehearsals
      .map((r) => ({ id: r.id, invited: invitedPeople(r, k.acts).includes(personId), attendance: r.attendance[personId] ?? null }))
      .filter((r) => r.invited || r.attendance),
    recorded: stats?.recorded ?? 0,
    rate: stats?.rate ?? null,
  }
  return { 'konzert.aufgaben': tasks, 'konzert.mein': mein }
}
