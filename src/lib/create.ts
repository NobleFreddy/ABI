/** Legt aus einer Schnellerfassung den passenden Eintrag an (Aufgabe, Termin oder Probe). */
import { useCore } from '../store/core'
import { useKonzert } from '../store/konzert'
import { AREA_BY_ID } from './areas'
import { formatDay, todayISO } from './dates'
import type { Parsed } from './quick'

export function createFromParsed(p: Parsed): { msg: string; href: string } {
  const when = p.date ? ` · ${formatDay(p.date)}${p.time ? ` ${p.time}` : ''}` : ''
  if (p.kind === 'rehearsal') {
    const id = useKonzert.getState().addRehearsal({
      title: p.title || 'Probe',
      date: p.date ?? todayISO(),
      start: p.time ?? '17:00',
      location: p.location ?? '',
    })
    return { msg: `Probe angelegt${when || ` · ${formatDay(p.date ?? todayISO())}`}`, href: `/konzert/proben?id=${id}` }
  }
  if (p.kind === 'event' && p.date) {
    useCore.getState().addEvent({
      title: p.title,
      date: p.date,
      time: p.time ?? undefined,
      area: p.area,
      type: 'termin',
      location: p.location ?? undefined,
    })
    return { msg: `Termin angelegt (${AREA_BY_ID[p.area].label})${when}`, href: '/kalender' }
  }
  useCore.getState().addTask({
    title: p.title,
    area: p.area,
    priority: p.priority,
    due: p.date ?? undefined,
    notes: p.location ? `Ort: ${p.location}` : undefined,
  })
  return { msg: `Aufgabe angelegt (${AREA_BY_ID[p.area].label})${when}`, href: p.area === 'konzert' ? '/konzert/aufgaben' : '/aufgaben' }
}

export function describeParsed(p: Parsed): string {
  const kind = p.kind === 'rehearsal' ? 'Probe' : p.kind === 'event' && p.date ? 'Termin' : 'Aufgabe'
  const parts = [kind, AREA_BY_ID[p.area].label]
  if (p.date) parts.push(formatDay(p.date) + (p.time ? ` ${p.time}` : ''))
  else if (p.time) parts.push(`${p.time} (ohne Datum → Aufgabe)`)
  if (p.location) parts.push(`@${p.location}`)
  if (p.priority === 1) parts.push('wichtig')
  return parts.join(' · ')
}
