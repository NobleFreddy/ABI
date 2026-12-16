/** Hausaufgaben: nach Fälligkeit gruppiert, Fällig „zur nächsten Stunde“ automatisch aus dem Stundenplan. */
import { useState } from 'react'
import { useCore, type Task } from '../../store/core'
import { useSchule } from '../../store/schule'
import { nextLessonDate } from '../../lib/schule'
import { addDays, formatDay, todayISO, weekStart } from '../../lib/dates'
import { SchoolSubjectSelect, SCHOOL_TASK_CATEGORIES, useTimetable } from '../../components/schule'
import { TaskEditor, TaskRow } from '../../components/tasks'
import { useToast } from '../../components/kit'
import { Button, Card, EmptyState, PageHeader, Select, Tabs, TextInput } from '../../components/ui'

export function HomeworkForm({ compact }: { compact?: boolean }) {
  const add = useCore((s) => s.addTask)
  const ctx = useTimetable()
  const show = useToast((s) => s.show)
  const [f, setF] = useState({ title: '', courseId: null as string | null, due: 'next' as 'next' | 'tomorrow' | 'date' | 'none', date: '', category: 'Hausaufgabe' })
  const today = todayISO()
  const next = f.courseId ? nextLessonDate(f.courseId, today, ctx) : null
  const dueDate = f.due === 'next' ? next : f.due === 'tomorrow' ? addDays(today, 1) : f.due === 'date' ? f.date || null : null
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!f.title.trim()) return
        add({ title: f.title.trim(), area: 'schule', category: f.category, courseId: f.courseId, due: dueDate ?? undefined })
        show(`${f.category} eingetragen${dueDate ? ` · ${formatDay(dueDate)}` : ''}`)
        setF({ ...f, title: '' })
      }}
    >
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2 sm:grid-cols-[10rem_1fr]'}>
        <SchoolSubjectSelect value={f.courseId} onChange={(id) => setF({ ...f, courseId: id })} />
        <div className={compact ? 'col-span-2 -order-1' : 'col-span-2 sm:col-span-1'}>
          <TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="z. B. S. 45 Nr. 3a–c" />
        </div>
        {compact && (
          <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {SCHOOL_TASK_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!compact && (
          <span className="w-40">
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {SCHOOL_TASK_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </span>
        )}
        <span className="w-52">
          <Select value={f.due} onChange={(e) => setF({ ...f, due: e.target.value as typeof f.due })}>
            <option value="next">zur nächsten Stunde</option>
            <option value="tomorrow">bis morgen</option>
            <option value="date">bis Datum …</option>
            <option value="none">ohne Datum</option>
          </Select>
        </span>
        {f.due === 'date' && (
          <span className="w-40">
            <TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </span>
        )}
        <span className="text-xs text-slate-500">
          {f.due === 'next' && (f.courseId ? (next ? `→ ${formatDay(next)}` : 'kein Termin im Stundenplan') : 'Fach wählen')}
        </span>
        <Button type="submit" variant="primary" icon="plus" disabled={!f.title.trim()} className="ml-auto">
          Eintragen
        </Button>
      </div>
    </form>
  )
}

export function Hausaufgaben() {
  const tasks = useCore((s) => s.tasks).filter((t) => t.area === 'schule')
  const subjects = useSchule((s) => s.subjects)
  const [tab, setTab] = useState<'offen' | 'erledigt'>('offen')
  const [subject, setSubject] = useState<string | null>(null)
  const [open, setOpen] = useState<Task | null>(null)
  const today = todayISO()
  const tomorrow = addDays(today, 1)
  const weekEnd = addDays(weekStart(today), 6)
  const list = tasks.filter((t) => (tab === 'offen' ? t.status !== 'done' : t.status === 'done') && (!subject || t.courseId === subject))
  const byDue = (a: Task, b: Task) => (a.due ?? '9999').localeCompare(b.due ?? '9999')

  const groups: [string, Task[]][] =
    tab === 'erledigt'
      ? [['Erledigt', [...list].sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))]]
      : [
          ['Überfällig', list.filter((t) => t.due && t.due < today)],
          ['Heute', list.filter((t) => t.due === today)],
          ['Morgen', list.filter((t) => t.due === tomorrow)],
          ['Diese Woche', list.filter((t) => t.due && t.due > tomorrow && t.due <= weekEnd)],
          ['Später', list.filter((t) => t.due && t.due > weekEnd && t.due > tomorrow)],
          ['Ohne Datum', list.filter((t) => !t.due)],
        ]

  return (
    <div>
      <PageHeader
        title="Hausaufgaben"
        subtitle={`${tasks.filter((t) => t.status !== 'done').length} offen · Tipp: „HA Mathe S. 45 nächste Stunde“ geht auch mit Strg + K`}
        actions={
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'offen', label: 'Offen' },
              { value: 'erledigt', label: 'Erledigt' },
            ]}
          />
        }
      />
      <Card className="mb-5">
        {subjects.length === 0 ? <p className="text-sm text-slate-500">Leg im Stundenplan deine Fächer an – dann wird „zur nächsten Stunde“ automatisch ausgerechnet.</p> : null}
        <HomeworkForm />
      </Card>
      {subjects.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <button onClick={() => setSubject(null)} className={chip(!subject)}>
            Alle Fächer
          </button>
          {subjects.map((s) => {
            const n = tasks.filter((t) => t.courseId === s.id && t.status !== 'done').length
            return (
              <button key={s.id} onClick={() => setSubject(subject === s.id ? null : s.id)} className={chip(subject === s.id)}>
                <span className="size-1.5 rounded-full" style={{ background: s.color }} />
                {s.name}
                {n > 0 && <span className="text-slate-400">{n}</span>}
              </button>
            )
          })}
        </div>
      )}
      {list.length === 0 ? (
        <Card>
          <EmptyState icon="checkSquare" title={tab === 'offen' ? 'Nichts offen' : 'Noch nichts erledigt'}>
            {tab === 'offen' ? 'Alle Hausaufgaben erledigt – stark.' : 'Erledigte Hausaufgaben erscheinen hier.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-5">
          {groups
            .filter(([, l]) => l.length)
            .map(([label, l]) => (
              <section key={label}>
                <h2 className="mb-1 px-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  {label} <span className="font-normal text-slate-400">{l.length}</span>
                </h2>
                <ul className="rounded-2xl border border-slate-200/70 bg-white p-1.5 dark:border-slate-800/80 dark:bg-slate-900/70">
                  {[...l].sort(byDue).map((t) => (
                    <TaskRow key={t.id} task={t} showArea={false} onOpen={() => setOpen(t)} />
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
      {open && <TaskEditor task={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

const chip = (on: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
    on ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
  }`
