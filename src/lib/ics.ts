/** Export als .ics, damit Termine im Handy-Kalender (Google, Apple, Outlook) erscheinen. */
import type { AgendaItem } from '../store/agenda'
import { KIND_LABEL } from '../store/agenda'
import { AREA_BY_ID } from './areas'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const ymd = (iso: string) => iso.replace(/-/g, '')
const hm = (t: string) => t.replace(':', '') + '00'

function addHour(t: string) {
  const [h, m] = t.split(':').map(Number)
  const total = Math.min(23 * 60 + 59, h * 60 + m + 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function toICS(items: AgendaItem[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kompass//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Kompass']
  for (const i of items) {
    if (i.kind === 'task') continue
    lines.push('BEGIN:VEVENT', `UID:${i.id}@kompass`, `DTSTAMP:${stamp}`)
    if (i.time) {
      lines.push(`DTSTART:${ymd(i.date)}T${hm(i.time)}`, `DTEND:${ymd(i.date)}T${hm(i.endTime || addHour(i.time))}`)
    } else {
      const next = new Date(i.date + 'T00:00:00')
      next.setDate(next.getDate() + 1)
      const n = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`
      lines.push(`DTSTART;VALUE=DATE:${ymd(i.date)}`, `DTEND;VALUE=DATE:${n}`)
    }
    lines.push(`SUMMARY:${esc(i.title)}`)
    if (i.location) lines.push(`LOCATION:${esc(i.location)}`)
    lines.push(`CATEGORIES:${esc(AREA_BY_ID[i.area]?.label ?? '')},${esc(KIND_LABEL[i.kind])}`, 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function downloadICS(items: AgendaItem[]) {
  const blob = new Blob([toICS(items)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'kompass-termine.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
