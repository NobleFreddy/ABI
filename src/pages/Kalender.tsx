/** Gemeinsamer Kalender für alle Bereiche: Abiprüfungen, Termine, Proben, Konzert, fällige Aufgaben. */
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AREAS, type AreaId } from '../lib/areas'
import { addDays, daysBetween, formatDate, formatDay, formatMonth, parseISO, toISO, todayISO, weekStart } from '../lib/dates'
import { downloadICS } from '../lib/ics'
import { useStore } from '../store/store'
import { useCore, type EventType } from '../store/core'
import { useAgenda, findConflicts, KIND_LABEL, type AgendaItem } from '../store/agenda'
import { AreaDot, AreaFilter, useToast } from '../components/kit'
import { Button, Callout, Card, Field, IconButton, PageHeader, Select, TextInput, cx } from '../components/ui'

export { useAgenda }

const EVENT_TYPES: EventType[] = ['termin', 'klausur', 'vorabi', 'abgabe', 'sonstiges']

export function AgendaRow({ item: a, compact }: { item: AgendaItem; compact?: boolean }) {
  const days = daysBetween(todayISO(), a.date)
  const inner = (
    <>
      <AreaDot area={a.area} className="mt-1.5 size-2" />
      <div className="min-w-0 flex-1">
        <div className={cx('truncate', (a.kind === 'abi' || a.kind === 'konzert') && 'font-semibold')}>{a.title}</div>
        <div className="text-xs text-slate-500">
          {formatDay(a.date)}
          {a.time && ` · ${a.time}`}
          {!compact && ` · ${KIND_LABEL[a.kind]}`}
        </div>
      </div>
      <span className="tabular shrink-0 text-xs text-slate-500">{days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} T.`}</span>
    </>
  )
  return (
    <li className="text-sm">
      {a.href ? (
        <Link to={a.href} className="flex items-start gap-2 rounded-md hover:opacity-80">
          {inner}
        </Link>
      ) : (
        <div className="flex items-start gap-2">{inner}</div>
      )}
    </li>
  )
}

export function Kalender() {
  const today = todayISO()
  const [month, setMonth] = useState(today.slice(0, 7) + '-01')
  const [selected, setSelected] = useState(today)
  const [area, setArea] = useState<AreaId | 'all'>('all')
  const all = useAgenda(true)
  const agenda = useMemo(() => (area === 'all' ? all : all.filter((a) => a.area === area)), [all, area])
  const byDate = useMemo(() => {
    const m = new Map<string, AgendaItem[]>()
    for (const a of agenda) m.set(a.date, [...(m.get(a.date) ?? []), a])
    return m
  }, [agenda])
  const conflicts = findConflicts(all).filter((c) => c.item.date >= today)

  const first = parseISO(month)
  const gridStart = weekStart(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const shift = (n: number) => {
    const d = parseISO(month)
    d.setMonth(d.getMonth() + n)
    setMonth(toISO(d).slice(0, 7) + '-01')
  }
  const upcoming = agenda.filter((a) => a.date >= today).slice(0, 14)

  return (
    <div>
      <PageHeader
        title="Kalender"
        subtitle="Alle Termine aus allen Bereichen – Abiprüfungen, Proben, Konzert, eigene Termine und fällige Aufgaben."
        actions={
          <Button size="sm" icon="download" onClick={() => downloadICS(all)} title="Als .ics-Datei für Google/Apple/Outlook-Kalender">
            In Handy-Kalender exportieren
          </Button>
        }
      />
      <div className="mb-4">
        <AreaFilter value={area} onChange={setArea} />
      </div>
      {conflicts.length > 0 && (
        <div className="mb-4 space-y-2">
          {conflicts.slice(0, 3).map((c) => (
            <Callout key={c.item.id} tone="amber" icon="alert">
              <strong>{c.item.title}</strong> am {formatDay(c.item.date)} fällt auf einen Abiprüfungstag ({c.exam.title}).
            </Callout>
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title={formatMonth(month)}
            icon="calendar"
            action={
              <div className="flex items-center gap-1">
                <IconButton icon="chevronLeft" label="Vorheriger Monat" onClick={() => shift(-1)} />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setMonth(today.slice(0, 7) + '-01')
                    setSelected(today)
                  }}
                >
                  Heute
                </Button>
                <IconButton icon="chevronRight" label="Nächster Monat" onClick={() => shift(1)} />
              </div>
            }
            bodyClass="p-2 sm:p-3"
          >
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
              {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {days.map((d) => {
                const inMonth = parseISO(d).getMonth() === first.getMonth()
                const items = byDate.get(d) ?? []
                return (
                  <button
                    key={d}
                    onClick={() => setSelected(d)}
                    className={cx(
                      'flex min-h-16 flex-col items-stretch rounded-lg border p-1 text-left transition sm:min-h-20',
                      d === selected ? 'border-slate-900 dark:border-white' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60',
                      !inMonth && 'opacity-35',
                    )}
                  >
                    <span
                      className={cx(
                        'tabular mb-0.5 inline-flex size-6 items-center justify-center self-start rounded-full text-xs font-medium',
                        d === today && 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
                      )}
                    >
                      {parseISO(d).getDate()}
                    </span>
                    <span className="hidden flex-col gap-0.5 sm:flex">
                      {items.slice(0, 3).map((it) => (
                        <span key={it.id} className="flex items-center gap-1 truncate text-[10px] leading-4">
                          <AreaDot area={it.area} className="size-1.5" />
                          <span className={cx('truncate', it.kind === 'task' && 'text-slate-500')}>
                            {it.time && <span className="tabular text-slate-500">{it.time} </span>}
                            {it.title}
                          </span>
                        </span>
                      ))}
                      {items.length > 3 && <span className="text-[10px] text-slate-500">+{items.length - 3}</span>}
                    </span>
                    <span className="flex gap-0.5 sm:hidden">
                      {items.slice(0, 4).map((it) => (
                        <AreaDot key={it.id} area={it.area} className="size-1.5" />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          </Card>
          <DayPanel date={selected} items={byDate.get(selected) ?? []} />
        </div>
        <Card title="Demnächst" icon="list">
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-500">Keine anstehenden Termine.</p>
          ) : (
            <ul className="space-y-2.5">
              {upcoming.map((a) => (
                <AgendaRow key={a.id} item={a} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function DayPanel({ date, items }: { date: string; items: AgendaItem[] }) {
  const addEvent = useCore((s) => s.addEvent)
  const removeEvent = useCore((s) => s.removeEvent)
  const toggleTask = useCore((s) => s.toggleTask)
  const toggleBuiltin = useStore((s) => s.toggleBuiltin)
  const show = useToast((s) => s.show)
  const [title, setTitle] = useState('')
  const [type, setType] = useState<EventType>('termin')
  const [area, setArea] = useState<AreaId>('privat')
  const [time, setTime] = useState('')

  return (
    <Card title={formatDate(date)} icon="calendar">
      {items.length === 0 ? (
        <p className="mb-4 text-sm text-slate-500">Keine Einträge an diesem Tag.</p>
      ) : (
        <ul className="mb-4 space-y-1.5">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50">
              <AreaDot area={it.area} />
              {it.time && <span className="tabular text-xs text-slate-500">{it.time}</span>}
              {it.href ? (
                <Link to={it.href} className="min-w-0 flex-1 truncate hover:underline">
                  {it.title}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 truncate">{it.title}</span>
              )}
              <span className="text-[11px] text-slate-400">{KIND_LABEL[it.kind]}</span>
              {it.source === 'event' && <IconButton icon="trash" label="Löschen" onClick={() => removeEvent(it.refId)} />}
              {it.source === 'builtin' && <IconButton icon="eyeOff" label="Ausblenden" onClick={() => toggleBuiltin(it.refId)} />}
              {it.source === 'task' && <IconButton icon="check" label="Erledigt" onClick={() => toggleTask(it.refId)} />}
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_8rem_8rem_6rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          addEvent({ title: title.trim(), date, type, area, time: time || undefined })
          show('Termin eingetragen')
          setTitle('')
          setTime('')
        }}
      >
        <div className="col-span-2 sm:col-span-1">
          <Field label="Neuer Termin">
            <TextInput value={title} placeholder="z. B. Klausur Latein" onChange={(e) => setTitle(e.target.value)} />
          </Field>
        </div>
        <Field label="Bereich">
          <Select value={area} onChange={(e) => setArea(e.target.value as AreaId)}>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Art">
          <Select value={type} onChange={(e) => setType(e.target.value as EventType)}>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {KIND_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Uhrzeit">
          <TextInput type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" icon="plus" disabled={!title.trim()}>
          Eintragen
        </Button>
      </form>
      <p className="mt-2 text-xs text-slate-500">Proben legst du unter Abikonzert → Proben an, Aufgaben mit Fälligkeit erscheinen automatisch.</p>
    </Card>
  )
}
