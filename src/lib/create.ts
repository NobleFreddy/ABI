/** Legt aus einer Schnellerfassung den passenden Eintrag an (Aufgabe, Termin, Probe oder Idee). */
import { useCore } from '../store/core'
import { useKonzert } from '../store/konzert'
import { useLeben } from '../store/leben'
import { useSchule } from '../store/schule'
import { AREA_BY_ID, type AreaId } from './areas'
import { formatDay, todayISO } from './dates'
import { parseQuick, type Parsed } from './quick'
import { lessonsOn, nextLessonDate } from './schule'

/** Schnellerfassung mit den Fächern aus dem Stundenplan auswerten. */
export function parseInput(text: string, defaultArea: AreaId = 'privat'): Parsed {
  const p = parseQuick(text, todayISO(), defaultArea, useSchule.getState().subjects)
  const s = useSchule.getState()
  if (p.nextLesson && p.courseId && !p.date) p.date = nextLessonDate(p.courseId, todayISO(), s)
  // Klausur ohne Uhrzeit: Zeit der Stunde aus dem Stundenplan übernehmen
  if (p.eventType === 'klausur' && p.courseId && p.date && !p.time) {
    const slot = lessonsOn(p.date, s).find((l) => l.subjectId === p.courseId)
    if (slot?.start) {
      p.time = slot.start
      p.endTime = slot.end
    }
  }
  return p
}

const subjectName = (id: string | null | undefined) => (id ? useSchule.getState().subjects.find((s) => s.id === id)?.name : undefined)

export function createFromParsed(p: Parsed): { msg: string; href: string } {
  const when = p.date ? ` · ${formatDay(p.date)}${p.time ? ` ${p.time}` : ''}` : ''
  if (p.kind === 'idea') {
    useLeben.getState().addNote({ title: '', body: p.title, inbox: true })
    return { msg: 'Idee in der Inbox gespeichert', href: '/notizen?ansicht=inbox' }
  }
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
      endTime: p.endTime ?? undefined,
      area: p.area,
      type: p.eventType ?? 'termin',
      location: p.location ?? undefined,
      courseId: p.courseId ?? null,
    })
    if (p.eventType === 'klausur') return { msg: `Klausur eingetragen${when}`, href: '/schule/klausuren' }
    return { msg: `Termin angelegt (${AREA_BY_ID[p.area].label})${when}`, href: '/kalender' }
  }
  useCore.getState().addTask({
    title: p.title,
    area: p.area,
    priority: p.priority,
    due: p.date ?? undefined,
    category: p.category ?? undefined,
    courseId: p.courseId ?? null,
    notes: p.location ? `Ort: ${p.location}` : undefined,
  })
  if (p.category === 'Hausaufgabe') return { msg: `Hausaufgabe eingetragen${subjectName(p.courseId) ? ` (${subjectName(p.courseId)})` : ''}${when}`, href: '/schule/hausaufgaben' }
  return { msg: `Aufgabe angelegt (${AREA_BY_ID[p.area].label})${when}`, href: p.area === 'konzert' ? '/konzert/aufgaben' : '/aufgaben' }
}

export function describeParsed(p: Parsed): string {
  if (p.kind === 'idea') return 'Idee · landet in der Inbox'
  const kind =
    p.kind === 'rehearsal'
      ? 'Probe'
      : p.category === 'Hausaufgabe'
        ? 'Hausaufgabe'
        : p.eventType === 'klausur' && p.date
          ? 'Klausur'
          : p.kind === 'event' && p.date
            ? 'Termin'
            : 'Aufgabe'
  const parts = [kind, AREA_BY_ID[p.area].label]
  const subj = subjectName(p.courseId)
  if (subj) parts.push(subj)
  if (p.date) parts.push((p.nextLesson ? 'nächste Stunde: ' : '') + formatDay(p.date) + (p.time ? ` ${p.time}` : ''))
  else if (p.nextLesson) parts.push(p.courseId ? 'kein Termin im Stundenplan' : 'Fach unbekannt')
  else if (p.time) parts.push(`${p.time} (ohne Datum → Aufgabe)`)
  if (p.location) parts.push(`@${p.location}`)
  if (p.priority === 1) parts.push('wichtig')
  return parts.join(' · ')
}
