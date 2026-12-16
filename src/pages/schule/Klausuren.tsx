/** Klausurplan: anstehende Klausuren mit Countdown, Lernplan per Klick, Ergebnisse und Schnitt pro Fach. */
import { useState } from 'react'
import { useCore, type CalEvent } from '../../store/core'
import { useSchule } from '../../store/schule'
import { addDays, daysBetween, formatDate, formatDay, formatShort, todayISO } from '../../lib/dates'
import { lessonsOn } from '../../lib/schule'
import { SchoolSubjectSelect, SubjectChip, useSubjectMap, useTimetable } from '../../components/schule'
import { useToast } from '../../components/kit'
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, TextInput, cx } from '../../components/ui'

const PREP = [
  { days: 7, title: 'Stoff sammeln & Lücken finden' },
  { days: 4, title: 'Üben: Aufgaben und alte Klausuren' },
  { days: 1, title: 'Wiederholen – und früh schlafen' },
]

const tone = (p: number) => (p >= 13 ? 'text-emerald-600' : p >= 10 ? 'text-sky-600' : p >= 5 ? 'text-amber-600' : 'text-rose-600')

export function Klausuren() {
  const events = useCore((s) => s.events).filter((e) => e.type === 'klausur')
  const tasks = useCore((s) => s.tasks)
  const addEvent = useCore((s) => s.addEvent)
  const updateEvent = useCore((s) => s.updateEvent)
  const removeEvent = useCore((s) => s.removeEvent)
  const addTask = useCore((s) => s.addTask)
  const subjects = useSchule((s) => s.subjects)
  const subjMap = useSubjectMap()
  const ctx = useTimetable()
  const show = useToast((s) => s.show)
  const today = todayISO()
  const [f, setF] = useState({ courseId: null as string | null, date: '', topic: '' })
  const [confirm, setConfirm] = useState<string | null>(null)

  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  const past = events.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date))

  // passende Uhrzeit aus dem Stundenplan vorschlagen
  const slot = f.courseId && f.date ? lessonsOn(f.date, ctx).find((l) => l.subjectId === f.courseId) : undefined

  const plan = (e: CalEvent) => {
    let n = 0
    for (const p of PREP) {
      const due = addDays(e.date, -p.days)
      if (due < today) continue
      addTask({ title: `${p.title} (${e.title})`, area: 'schule', category: 'Lernen', courseId: e.courseId ?? null, due, eventId: e.id, priority: p.days === 1 ? 1 : 2 })
      n++
    }
    show(n ? `${n} Lernschritte angelegt` : 'Zu kurzfristig für einen Lernplan')
  }

  // Schnitt pro Fach
  const results = new Map<string, number[]>()
  for (const e of events) if (e.result != null && e.courseId) results.set(e.courseId, [...(results.get(e.courseId) ?? []), e.result])

  return (
    <div>
      <PageHeader title="Klausuren" subtitle="Klausurplan mit Countdown – Kompass legt auf Wunsch einen Lernplan an." />
      <Card className="mb-5">
        <form
          className="grid grid-cols-2 gap-2 sm:grid-cols-[10rem_10rem_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            if (!f.date) return
            const subj = f.courseId ? subjMap.get(f.courseId) : undefined
            addEvent({
              title: `Klausur ${subj?.name ?? ''}`.trim(),
              date: f.date,
              time: slot?.start || undefined,
              endTime: slot?.end || undefined,
              area: 'schule',
              type: 'klausur',
              courseId: f.courseId,
              notes: f.topic || undefined,
            })
            show(`Klausur eingetragen · ${formatDay(f.date)}`)
            setF({ courseId: null, date: '', topic: '' })
          }}
        >
          <SchoolSubjectSelect value={f.courseId} onChange={(id) => setF({ ...f, courseId: id })} />
          <TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <div className="col-span-2 sm:col-span-1">
            <TextInput value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} placeholder="Thema (optional)" />
          </div>
          <Button type="submit" variant="primary" icon="plus" disabled={!f.date} className="col-span-2 sm:col-span-1">
            Eintragen
          </Button>
        </form>
        {slot && (
          <p className="mt-2 text-xs text-slate-500">
            Laut Stundenplan {slot.start}–{slot.end} ({slot.period}.{slot.span > 1 ? `/${slot.period + 1}.` : ''} Stunde)
          </p>
        )}
        {subjects.length === 0 && <p className="mt-2 text-xs text-slate-500">Mit Fächern im Stundenplan werden Klausuren farbig und bekommen die passende Uhrzeit.</p>}
      </Card>

      {events.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="Keine Klausuren eingetragen">
            Trag deine Klausurtermine ein – sie erscheinen auch im Kalender und auf „Heute“.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <section className="space-y-2 lg:col-span-3">
            <h2 className="px-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">Anstehend</h2>
            {upcoming.length === 0 && <p className="px-1 text-sm text-slate-500">Keine anstehenden Klausuren.</p>}
            {upcoming.map((e) => {
              const days = daysBetween(today, e.date)
              const prep = tasks.filter((t) => t.eventId === e.id)
              const done = prep.filter((t) => t.status === 'done').length
              return (
                <div key={e.id} className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3 dark:border-slate-800/80 dark:bg-slate-900/70">
                  <div className={cx('flex size-14 shrink-0 flex-col items-center justify-center rounded-xl', days <= 3 ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' : days <= 7 ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : 'bg-slate-100 dark:bg-slate-800')}>
                    <span className="tabular text-lg leading-none font-semibold">{days}</span>
                    <span className="text-[10px]">{days === 1 ? 'Tag' : 'Tage'}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <SubjectChip subject={e.courseId ? subjMap.get(e.courseId) : undefined} />
                      <span className="truncate font-medium">{e.title}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatDate(e.date)}
                      {e.time && ` · ${e.time}${e.endTime ? `–${e.endTime}` : ''}`}
                      {e.notes && ` · ${e.notes}`}
                    </div>
                    {prep.length > 0 && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        Lernplan: {done}/{prep.length} erledigt
                      </div>
                    )}
                  </div>
                  {prep.length === 0 && days >= 2 && (
                    <Button size="sm" icon="sparkles" onClick={() => plan(e)}>
                      Lernplan
                    </Button>
                  )}
                  {confirm === e.id ? (
                    <Button size="sm" variant="danger" onClick={() => removeEvent(e.id)}>
                      Löschen
                    </Button>
                  ) : (
                    <IconButton icon="trash" label="Löschen" onClick={() => setConfirm(e.id)} />
                  )}
                </div>
              )
            })}
          </section>
          <section className="space-y-4 lg:col-span-2">
            {results.size > 0 && (
              <Card title="Schnitt pro Fach" icon="grades">
                <ul className="space-y-1.5 text-sm">
                  {[...results.entries()].map(([id, r]) => {
                    const avg = r.reduce((a, b) => a + b, 0) / r.length
                    return (
                      <li key={id} className="flex items-center gap-2">
                        <SubjectChip subject={subjMap.get(id)} />
                        <span className="flex-1 truncate">{subjMap.get(id)?.name}</span>
                        <span className="text-xs text-slate-500">{r.length}×</span>
                        <span className={cx('tabular w-12 text-right font-semibold', tone(avg))}>{avg.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-2 text-[11px] text-slate-500">Punkte (0–15). Für die Abi-Rechnung zählen die Halbjahresnoten unter „Noten & Kurse“.</p>
              </Card>
            )}
            <div>
              <h2 className="mb-2 px-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">Geschrieben</h2>
              {past.length === 0 ? (
                <p className="px-1 text-sm text-slate-500">Noch keine.</p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white px-3 dark:divide-slate-800 dark:border-slate-800/80 dark:bg-slate-900/70">
                  {past.map((e) => (
                    <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
                      <SubjectChip subject={e.courseId ? subjMap.get(e.courseId) : undefined} />
                      <span className="min-w-0 flex-1 truncate">
                        {e.title} <span className="text-xs text-slate-400">· {formatShort(e.date)}</span>
                      </span>
                      <TextInput
                        inputMode="numeric"
                        value={e.result ?? ''}
                        placeholder="Punkte"
                        onChange={(ev) => {
                          const v = ev.target.value.trim()
                          const n = Number(v)
                          updateEvent(e.id, { result: v === '' || Number.isNaN(n) ? null : Math.max(0, Math.min(15, Math.round(n))) })
                        }}
                        className="h-8 w-20 text-right"
                      />
                      {e.result != null && <Badge tone={e.result >= 10 ? 'green' : e.result >= 5 ? 'amber' : 'red'}>{e.result} P.</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
