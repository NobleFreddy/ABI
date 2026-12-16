/**
 * Schnellerfassung in normaler Sprache, z. B.
 *   „Probe Fr 17 Uhr @Aula“          → Probe (Abikonzert) am nächsten Freitag 17:00 in der Aula
 *   „Mathe Altklausur morgen #abi !“ → Aufgabe (Abi), fällig morgen, wichtig
 *   „Zahnarzt 23.12. 9:30“           → Termin (Privat) am 23.12. um 09:30
 *   „HA Mathe S. 45 nächste Stunde“  → Hausaufgabe (Schule, Mathe), fällig zur nächsten Mathestunde
 *   „Klausur Latein 14.01.“          → Klausur (Schule, Latein) am 14.01.
 *   „Idee: Motto 80er“               → Notiz in der Ideen-Inbox
 */
import { AREA_TAGS, type AreaId } from './areas'
import { addDays, parseISO, toISO } from './dates'

export interface Parsed {
  kind: 'task' | 'event' | 'rehearsal' | 'idea'
  title: string
  date: string | null
  time: string | null
  area: AreaId
  priority: 1 | 2 | 3
  location: string | null
  /** z. B. „Hausaufgabe“ */
  category?: string | null
  /** Schulfach (ID aus dem Stundenplan) */
  courseId?: string | null
  eventType?: 'klausur' | null
  /** fällig zur nächsten Stunde des Fachs */
  nextLesson?: boolean
  /** Ende (z. B. Klausur über eine Doppelstunde, aus dem Stundenplan) */
  endTime?: string | null
}

export interface QuickSubject {
  id: string
  name: string
  short: string
}

const SUBJECT_ALIASES: Record<string, string> = { erdkunde: 'geographie', ek: 'geographie', ge: 'geschichte', sowi: 'sozialwissenschaften', reli: 'religion', philo: 'philosophie', info: 'informatik', ph: 'physik', ch: 'chemie' }

/** Fach im Text finden (Name, Anfang des Namens wie „Mathe“, Kürzel oder übliche Abkürzung). */
export function findSubject(text: string, subjects: QuickSubject[]): QuickSubject | null {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? []
  // Kürzel (z. B. „M“, „GE“) nur exakt in der geschriebenen Form, damit normale Wörter nicht greifen
  const tokens = new Set(text.split(/[\s,.:;!?()]+/).filter(Boolean))
  for (const w of words) {
    const alias = SUBJECT_ALIASES[w]
    for (const s of subjects) {
      const name = s.name.toLowerCase()
      if (alias && name.startsWith(alias)) return s
      if (w.length >= 3 && name.startsWith(w)) return s
    }
  }
  return subjects.find((s) => s.short && tokens.has(s.short)) ?? null
}

const WEEKDAYS: Record<string, number> = {
  so: 0,
  sonntag: 0,
  mo: 1,
  montag: 1,
  di: 2,
  dienstag: 2,
  mi: 3,
  mittwoch: 3,
  do: 4,
  donnerstag: 4,
  fr: 5,
  freitag: 5,
  sa: 6,
  samstag: 6,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** nächster Wochentag strikt nach heute */
function nextWeekday(today: string, wd: number): string {
  const d = parseISO(today)
  let diff = (wd - d.getDay() + 7) % 7
  if (diff === 0) diff = 7
  return addDays(today, diff)
}

export function parseQuick(input: string, today: string, defaultArea: AreaId = 'privat', subjects: QuickSubject[] = []): Parsed {
  // Idee/Notiz → Inbox, ohne weitere Auswertung
  const idea = input.trim().match(/^(idee|notiz|gedanke)\s*:\s*(.*)$/is)
  if (idea) return { kind: 'idea', title: idea[2].trim(), date: null, time: null, area: 'privat', priority: 2, location: null }

  let text = ` ${input.trim()} `
  let area: AreaId | null = null
  let priority: 1 | 2 | 3 = 2
  let location: string | null = null
  let date: string | null = null
  let time: string | null = null

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = text.match(re)
    if (m && fn(m) !== false) text = text.replace(m[0], ' ')
  }

  // #bereich
  for (const m of [...text.matchAll(/\s#([\p{L}\d]+)/gu)]) {
    const a = AREA_TAGS[m[1].toLowerCase()]
    if (a) {
      area = area ?? a
      text = text.replace(m[0], ' ')
    }
  }
  // Priorität: ! oder !!
  take(/\s!{1,3}(?=\s)/, () => {
    priority = 1
  })
  // @Ort (bis zum nächsten Leerzeichen; mit Unterstrich für mehrere Wörter)
  take(/\s@([^\s]+)/, (m) => {
    location = m[1].replace(/_/g, ' ')
  })

  // Uhrzeit: 17:30, 17.30 Uhr, 17 Uhr, um 17
  take(/\s(?:um\s+)?(\d{1,2})[:.](\d{2})(?:\s*uhr)?(?=\s)/i, (m) => {
    const h = Number(m[1])
    const min = Number(m[2])
    // „17.12“ ohne „Uhr“/„:“ ist eher ein Datum
    if (!m[0].includes(':') && !/uhr/i.test(m[0]) && !/um/i.test(m[0])) return false
    if (h > 23 || min > 59) return false
    time = `${pad(h)}:${pad(min)}`
  })
  if (!time)
    take(/\s(?:um\s+)?(\d{1,2})\s*uhr(?=\s)/i, (m) => {
      const h = Number(m[1])
      if (h > 23) return false
      time = `${pad(h)}:00`
    })
  if (!time)
    take(/\sum\s+(\d{1,2})(?=\s)/i, (m) => {
      const h = Number(m[1])
      if (h > 23) return false
      time = `${pad(h)}:00`
    })

  let nextLesson = false
  take(/\s(?:zur\s+|bis\s+(?:zur\s+)?)?(?:nächsten|naechsten|nächste|naechste)\s+stunde(?=\s)/i, () => {
    nextLesson = true
  })

  // Datum
  take(/\s(übermorgen|uebermorgen)(?=\s)/i, () => {
    date = addDays(today, 2)
  })
  if (!date)
    take(/\s(heute)(?=\s)/i, () => {
      date = today
    })
  if (!date)
    take(/\s(morgen)(?=\s)/i, () => {
      date = addDays(today, 1)
    })
  if (!date)
    take(/\sin\s+(\d{1,3})\s+(tag|tagen|woche|wochen)(?=\s)/i, (m) => {
      const n = Number(m[1])
      date = addDays(today, /woche/i.test(m[2]) ? n * 7 : n)
    })
  if (!date)
    take(/\s(?:am\s+)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=\s)/, (m) => {
      const d = Number(m[1])
      const mo = Number(m[2])
      if (d < 1 || d > 31 || mo < 1 || mo > 12) return false
      const t = parseISO(today)
      let y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : t.getFullYear()
      let iso = toISO(new Date(y, mo - 1, d))
      if (!m[3] && iso < today) {
        y += 1
        iso = toISO(new Date(y, mo - 1, d))
      }
      date = iso
    })
  if (!date)
    take(/\s(?:am\s+|nächsten\s+|naechsten\s+|kommenden\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|mo|di|mi|do|fr|sa|so)\.?(?=\s)/i, (m) => {
      date = nextWeekday(today, WEEKDAYS[m[1].toLowerCase()])
    })

  let title = text.replace(/\s+/g, ' ').trim()
  title = title.replace(/^(am|um|bis)\s+/i, '').replace(/\s+(am|um|bis)$/i, '')

  let kind: Parsed['kind'] = time ? 'event' : 'task'
  let category: string | null = null
  let eventType: 'klausur' | null = null
  if (/^probe\b/i.test(title) && (area == null || area === 'konzert')) {
    kind = 'rehearsal'
    area = 'konzert'
  }
  const ha = title.match(/^(ha|hü|hausaufgaben?)\b[:\s]*/i)
  if (ha) {
    kind = 'task'
    category = 'Hausaufgabe'
    area = area ?? 'schule'
    title = title.slice(ha[0].length).trim() || 'Hausaufgabe'
  } else if (/^(klausur|klassenarbeit|test)\b/i.test(title)) {
    eventType = 'klausur'
    area = area ?? 'schule'
    if (date) kind = 'event'
  }
  const finalArea = area ?? defaultArea
  const subject = finalArea === 'schule' || category || eventType || nextLesson ? findSubject(title, subjects) : null

  return {
    kind,
    title: title || (kind === 'rehearsal' ? 'Probe' : ''),
    date,
    time,
    area: subject && !area ? 'schule' : finalArea,
    priority,
    location,
    category,
    courseId: subject?.id ?? null,
    eventType,
    nextLesson,
  }
}
