/** Strg + K: alles durchsuchen, überall hinspringen, direkt Aufgaben/Termine/Proben anlegen. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { create } from 'zustand'
import { createFromParsed, describeParsed, parseInput } from '../lib/create'
import { formatShort } from '../lib/dates'
import { useCore } from '../store/core'
import { useStufe } from '../store/stufe'
import { useKonzert } from '../store/konzert'
import { useLeben } from '../store/leben'
import { noteTitle } from '../lib/notes'
import { ALL_TOPICS } from '../content'
import { Icon, type IconName } from './Icon'
import { useToast } from './kit'
import { cx } from './ui'

export const usePalette = create<{ open: boolean; setOpen: (v: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

export const PAGES: { to: string; label: string; icon: IconName; keys: string }[] = [
  { to: '/', label: 'Heute', icon: 'sun', keys: 'start übersicht dashboard heute' },
  { to: '/kalender', label: 'Kalender', icon: 'calendar', keys: 'termine woche monat ics export' },
  { to: '/aufgaben', label: 'Aufgaben', icon: 'checkSquare', keys: 'todo to-do aufgaben erledigen' },
  { to: '/abi', label: 'Abi · Übersicht', icon: 'grades', keys: 'abitur prognose countdown' },
  { to: '/noten', label: 'Abi · Noten & Kurse', icon: 'grades', keys: 'noten kurse punkte halbjahr' },
  { to: '/rechner', label: 'Abi · Rechner', icon: 'calculator', keys: 'abi rechner block zielrechner' },
  { to: '/simulation', label: 'Abi · Simulation', icon: 'sparkles', keys: 'simulation schnitt hochrechnung' },
  { to: '/lernplan', label: 'Abi · Lernplan', icon: 'map', keys: 'lernplan themen wochenplan altklausuren' },
  { to: '/karteikarten', label: 'Abi · Karteikarten', icon: 'cards', keys: 'karteikarten lernen wiederholen' },
  { to: '/quiz', label: 'Abi · Quiz', icon: 'quiz', keys: 'quiz fragen test' },
  { to: '/timer', label: 'Abi · Lern-Timer', icon: 'timer', keys: 'timer pomodoro lernzeit statistik' },
  { to: '/konzert', label: 'Abikonzert · Übersicht', icon: 'music', keys: 'konzert abikonzert übersicht' },
  { to: '/konzert/programm', label: 'Abikonzert · Programm', icon: 'list', keys: 'programm ablauf setlist nummern acts' },
  { to: '/konzert/proben', label: 'Abikonzert · Proben', icon: 'mic', keys: 'proben anwesenheit probe' },
  { to: '/konzert/aufgaben', label: 'Abikonzert · Aufgaben', icon: 'checkSquare', keys: 'konzert aufgaben board' },
  { to: '/konzert/kasse', label: 'Abikonzert · Kasse & Tickets', icon: 'wallet', keys: 'kasse tickets geld finanzen budget' },
  { to: '/konzert/material', label: 'Abikonzert · Material', icon: 'package', keys: 'material technik ausleihe' },
  { to: '/konzert/live', label: 'Abikonzert · Live-Modus', icon: 'play', keys: 'live konzerttag bühne' },
  { to: '/stufe', label: 'Stufenliste', icon: 'users', keys: 'stufe personen mitschüler liste' },
  { to: '/schule', label: 'Schule · Übersicht', icon: 'book', keys: 'schule heute stunden unterricht' },
  { to: '/schule/stundenplan', label: 'Schule · Stundenplan', icon: 'clock', keys: 'stundenplan fächer räume a/b woche ferien' },
  { to: '/schule/hausaufgaben', label: 'Schule · Hausaufgaben', icon: 'checkSquare', keys: 'hausaufgaben ha hü' },
  { to: '/schule/klausuren', label: 'Schule · Klausuren', icon: 'calendar', keys: 'klausuren klausurplan test lernplan' },
  { to: '/schule/fehlzeiten', label: 'Schule · Fehlzeiten', icon: 'alert', keys: 'fehlzeiten fehlstunden krank entschuldigung attest' },
  { to: '/gewohnheiten', label: 'Gewohnheiten', icon: 'flame', keys: 'gewohnheiten habits serie streak stimmung schlaf' },
  { to: '/journal', label: 'Journal', icon: 'book', keys: 'journal tagebuch tagesfrage' },
  { to: '/notizen', label: 'Notizen & Ideen', icon: 'inbox', keys: 'notizen ideen inbox notiz' },
  { to: '/einstellungen', label: 'Einstellungen & Backup', icon: 'settings', keys: 'einstellungen backup export import' },
  { to: '/mitglieder', label: 'Mitglieder & Freigaben', icon: 'users', keys: 'mitglieder einladung link rollen rechte freigabe konto' },
]

interface Result {
  id: string
  icon: IconName
  label: string
  hint?: string
  run: () => void
}

export function CommandPalette() {
  const { open, setOpen } = usePalette()
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const nav = useNavigate()
  const show = useToast((s) => s.show)
  const inputRef = useRef<HTMLInputElement>(null)
  const tasks = useCore((s) => s.tasks)
  const people = useStufe((s) => s.people)
  const acts = useKonzert((s) => s.acts)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const notes = useLeben((s) => s.notes)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!usePalette.getState().open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  useEffect(() => {
    if (open) {
      setQ('')
      setIdx(0)
      setTimeout(() => inputRef.current?.focus(), 10)
    }
  }, [open])

  const results = useMemo<{ group: string; items: Result[] }[]>(() => {
    const close = () => setOpen(false)
    const go = (to: string) => () => {
      nav(to)
      close()
    }
    const term = q.trim().toLowerCase()
    const groups: { group: string; items: Result[] }[] = []
    let create: { group: string; items: Result[] } | null = null
    let looksLikeCapture = false
    if (term) {
      const p = parseInput(q)
      // Datum, Uhrzeit, #Bereich, !, @Ort oder mehrere Wörter → eher etwas Neues als eine Suche
      looksLikeCapture = Boolean(p.date || p.time || /[#!@]/.test(q) || q.trim().split(/\s+/).length >= 3 || p.kind !== 'task' || p.category)
      if (p.title)
        create = {
          group: 'Anlegen',
          items: [
            {
              id: 'create',
              icon: 'plus',
              label: `„${p.title}“ anlegen`,
              hint: describeParsed(p),
              run: () => {
                const r = createFromParsed(p)
                show(r.msg, r.href)
                close()
              },
            },
          ],
        }
    }
    const match = (s: string) => !term || s.toLowerCase().includes(term)
    const pages = PAGES.filter((pg) => match(pg.label) || (term && pg.keys.includes(term))).map((pg) => ({
      id: `page-${pg.to}`,
      icon: pg.icon,
      label: pg.label,
      run: go(pg.to),
    }))
    if (pages.length) groups.push({ group: 'Seiten', items: term ? pages : pages.slice(0, 8) })
    if (term) {
      const t = tasks
        .filter((x) => x.status !== 'done' && match(x.title))
        .slice(0, 5)
        .map((x) => ({
          id: `task-${x.id}`,
          icon: 'checkSquare' as IconName,
          label: x.title,
          hint: x.due ? `fällig ${formatShort(x.due)}` : 'Aufgabe',
          run: go(x.area === 'konzert' ? '/konzert/aufgaben' : x.area === 'schule' ? '/schule/hausaufgaben' : '/aufgaben'),
        }))
      if (t.length) groups.push({ group: 'Aufgaben', items: t })
      const pe = people
        .filter((x) => match(x.name) || x.tags.some((tg) => tg.toLowerCase().includes(term)))
        .slice(0, 5)
        .map((x) => ({ id: `p-${x.id}`, icon: 'user' as IconName, label: x.name, hint: x.tags.join(', '), run: go(`/stufe?person=${x.id}`) }))
      if (pe.length) groups.push({ group: 'Personen', items: pe })
      const ac = acts
        .filter((x) => match(x.title))
        .slice(0, 5)
        .map((x) => ({ id: `a-${x.id}`, icon: 'music' as IconName, label: x.title, hint: 'Programmpunkt', run: go(`/konzert/programm?act=${x.id}`) }))
      if (ac.length) groups.push({ group: 'Programm', items: ac })
      const re = rehearsals
        .filter((x) => match(`${x.title} ${x.location}`))
        .slice(0, 4)
        .map((x) => ({ id: `r-${x.id}`, icon: 'mic' as IconName, label: `${x.title} · ${formatShort(x.date)}`, hint: x.location, run: go(`/konzert/proben?id=${x.id}`) }))
      if (re.length) groups.push({ group: 'Proben', items: re })
      const to = ALL_TOPICS.filter((x) => match(x.title))
        .slice(0, 5)
        .map((x) => ({ id: `t-${x.id}`, icon: 'map' as IconName, label: x.title, hint: 'Abi-Thema', run: go(`/lernplan?fach=${x.subjectId}`) }))
      if (to.length) groups.push({ group: 'Abi-Themen', items: to })
      const no = notes
        .filter((x) => match(`${x.title} ${x.body}`))
        .slice(0, 5)
        .map((x) => ({ id: `n-${x.id}`, icon: (x.inbox ? 'inbox' : 'edit') as IconName, label: noteTitle(x), hint: x.inbox ? 'Idee' : 'Notiz', run: go(x.inbox ? '/notizen?ansicht=inbox' : `/notizen?ansicht=notizen&id=${x.id}`) }))
      if (no.length) groups.push({ group: 'Notizen', items: no })
    }
    // Bei einer reinen Suche mit Treffern steht „Anlegen“ hinten, damit Enter den Treffer öffnet.
    if (create) {
      if (looksLikeCapture || groups.length === 0) groups.unshift(create)
      else groups.push(create)
    }
    return groups
  }, [q, tasks, people, acts, rehearsals, notes, nav, setOpen, show])

  const flat = results.flatMap((g) => g.items)
  useEffect(() => setIdx(0), [q])

  if (!open) return null
  return (
    <div className="no-print fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div
        role="dialog"
        aria-label="Suchen und erstellen"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 dark:border-slate-800">
          <Icon name="search" className="size-4 text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIdx((i) => Math.min(flat.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIdx((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                flat[idx]?.run()
              }
            }}
            placeholder="Suchen oder anlegen … z. B. „Probe Fr 17 Uhr @Aula“"
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-slate-200 px-1.5 text-[10px] text-slate-400 dark:border-slate-700">Esc</kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {flat.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500">Nichts gefunden.</p>}
          {results.map((g) => (
            <div key={g.group} className="mb-1">
              <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{g.group}</div>
              {g.items.map((r) => {
                const i = flat.indexOf(r)
                return (
                  <button
                    key={r.id}
                    onMouseEnter={() => setIdx(i)}
                    onClick={r.run}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm',
                      i === idx ? 'bg-slate-100 dark:bg-slate-800' : '',
                    )}
                  >
                    <Icon name={r.icon} className="size-4 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate">{r.label}</span>
                    {r.hint && <span className="max-w-[45%] truncate text-xs text-slate-400">{r.hint}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <div className="flex gap-4 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          <span>↑↓ wählen</span>
          <span>↵ öffnen / anlegen</span>
          <span>#konzert #abi #schule #privat · ! wichtig · @Ort</span>
        </div>
      </div>
    </div>
  )
}
