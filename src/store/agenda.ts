/** Führt Termine aus allen Bereichen zusammen: Abi-Prüfungen, eigene Termine, Proben, Konzert, fällige Aufgaben. */
import { useMemo } from 'react'
import { builtinEvents } from '../content/subjects'
import type { SubjectId } from '../content/types'
import type { AreaId } from '../lib/areas'
import { useStore } from './store'
import { useCore, type EventType } from './core'
import { useKonzert } from './konzert'

export type AgendaKind = 'abi' | 'info' | EventType | 'probe' | 'konzert' | 'task'

export interface AgendaItem {
  id: string
  date: string
  time?: string
  endTime?: string
  title: string
  kind: AgendaKind
  area: AreaId
  subjectId?: SubjectId | null
  location?: string
  href?: string
  source: 'builtin' | 'event' | 'rehearsal' | 'concert' | 'task'
  refId: string
}

export const KIND_LABEL: Record<AgendaKind, string> = {
  abi: 'Abiprüfung',
  info: 'Info',
  klausur: 'Klausur',
  abgabe: 'Abgabe',
  vorabi: 'Vorabi',
  termin: 'Termin',
  sonstiges: 'Sonstiges',
  probe: 'Probe',
  konzert: 'Abikonzert',
  task: 'Aufgabe',
}

export function useAgenda(includeTasks = true): AgendaItem[] {
  const examDates = useStore((s) => s.settings.examDates)
  const hidden = useStore((s) => s.hiddenBuiltins)
  const events = useCore((s) => s.events)
  const tasks = useCore((s) => s.tasks)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const info = useKonzert((s) => s.info)

  return useMemo(() => {
    const hiddenSet = new Set(hidden)
    const items: AgendaItem[] = [
      ...builtinEvents(examDates)
        .filter((b) => !hiddenSet.has(b.id))
        .map(
          (b): AgendaItem => ({
            id: b.id,
            date: b.date,
            title: b.title,
            kind: b.kind,
            area: 'abi',
            subjectId: b.subjectId,
            href: b.subjectId ? `/lernplan?fach=${b.subjectId}` : '/abi',
            source: 'builtin',
            refId: b.id,
          }),
        ),
      ...events.map(
        (e): AgendaItem => ({
          id: e.id,
          date: e.date,
          time: e.time,
          endTime: e.endTime,
          title: e.title,
          kind: e.type,
          area: e.area,
          subjectId: e.subjectId,
          location: e.location,
          source: 'event',
          refId: e.id,
        }),
      ),
      ...rehearsals.map(
        (r): AgendaItem => ({
          id: `probe-${r.id}`,
          date: r.date,
          time: r.start,
          endTime: r.end || undefined,
          title: r.title || 'Probe',
          kind: 'probe',
          area: 'konzert',
          location: r.location,
          href: `/konzert/proben?id=${r.id}`,
          source: 'rehearsal',
          refId: r.id,
        }),
      ),
    ]
    if (info.date)
      items.push({
        id: 'konzert-termin',
        date: info.date,
        time: info.startTime,
        title: info.title || 'Abikonzert',
        kind: 'konzert',
        area: 'konzert',
        location: info.location,
        href: '/konzert',
        source: 'concert',
        refId: 'konzert',
      })
    if (includeTasks)
      for (const t of tasks)
        if (t.due && t.status !== 'done')
          items.push({
            id: `task-${t.id}`,
            date: t.due,
            title: t.title,
            kind: 'task',
            area: t.area,
            subjectId: t.subjectId,
            href: '/aufgaben',
            source: 'task',
            refId: t.id,
          })
    return items.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99'))
  }, [examDates, hidden, events, tasks, rehearsals, info, includeTasks])
}

/** Proben (oder andere Termine), die auf einen Abiprüfungstag fallen. */
export function findConflicts(items: AgendaItem[]) {
  const examDays = new Map(items.filter((i) => i.kind === 'abi').map((i) => [i.date, i]))
  return items
    .filter((i) => i.kind !== 'abi' && i.kind !== 'info' && i.kind !== 'task' && examDays.has(i.date))
    .map((i) => ({ item: i, exam: examDays.get(i.date)! }))
}
