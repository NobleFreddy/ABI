/** Schule – Übersicht: nächster Schultag mit Stunden und Hausaufgaben, Klausuren, Fehlzeiten, Ferien. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useCore } from '../../store/core'
import { useSchule } from '../../store/schule'
import { currentLesson, excuseDeadline, holidayOn, isSchoolDay, lessonsOn, nextSchoolDay, weekType } from '../../lib/schule'
import { addDays, daysBetween, formatDate, formatDay, todayISO } from '../../lib/dates'
import { SubjectChip, useSubjectMap, useTimetable } from '../../components/schule'
import { TaskEditor, TaskRow } from '../../components/tasks'
import { HomeworkForm } from './Hausaufgaben'
import { ImportCoursesButton } from './Stundenplan'
import type { Task } from '../../store/core'
import { ButtonLink, Card, EmptyState, PageHeader, cx } from '../../components/ui'

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])
  return now
}

export function SchuleUebersicht() {
  const subjects = useSchule((s) => s.subjects)
  const holidays = useSchule((s) => s.holidays)
  const settings = useSchule((s) => s.settings)
  const absences = useSchule((s) => s.absences)
  const tasks = useCore((s) => s.tasks)
  const events = useCore((s) => s.events)
  const ctx = useTimetable()
  const subjMap = useSubjectMap()
  const now = useNow()
  const today = todayISO()
  const nowStr = now.toTimeString().slice(0, 5)
  const [open, setOpen] = useState<Task | null>(null)

  // Welcher Tag wird gezeigt? Heute, solange noch Unterricht ist – sonst der nächste Schultag.
  const todaySlots = lessonsOn(today, ctx)
  const schoolOver = todaySlots.length === 0 || todaySlots[todaySlots.length - 1].end <= nowStr
  const day = schoolOver ? nextSchoolDay(today, holidays) : today
  const slots = day === today ? todaySlots : lessonsOn(day, ctx)
  const { current, next } = day === today ? currentLesson(slots, nowStr) : { current: null, next: null }

  const hw = tasks.filter((t) => t.area === 'schule' && t.status !== 'done')
  const exams = events.filter((e) => e.type === 'klausur' && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  const openAbs = absences.filter((a) => a.status === 'offen')

  const holiday = holidayOn(today, holidays)
  const nextHoliday = holidays.filter((h) => h.from > today && daysBetween(h.from, h.to) >= 2).sort((a, b) => a.from.localeCompare(b.from))[0]
  let schoolDaysLeft = 0
  if (nextHoliday) for (let d = schoolOver ? addDays(today, 1) : today; d < nextHoliday.from; d = addDays(d, 1)) if (isSchoolDay(d, holidays)) schoolDaysLeft++

  const subtitle = holiday
    ? `${holiday.label} bis ${formatDate(holiday.to)} – genieß die freie Zeit.`
    : [
        formatDate(today),
        settings.abWeeks ? `${weekType(today, settings)}-Woche` : null,
        nextHoliday ? `noch ${schoolDaysLeft} Schultage bis ${nextHoliday.label === 'Sommerferien' ? 'zu den Sommerferien' : `zu den ${nextHoliday.label}`}` : null,
      ]
        .filter(Boolean)
        .join(' · ')

  if (subjects.length === 0)
    return (
      <div>
        <PageHeader title="Schule" subtitle={subtitle} />
        <Card>
          <EmptyState icon="book" title="Richte deinen Stundenplan ein">
            Dann zeigt dir Kompass jeden Tag deine Stunden, weiß, wann Hausaufgaben fällig sind, und zählt Fehlstunden automatisch.
          </EmptyState>
          <div className="flex flex-wrap justify-center gap-2 pb-2">
            <ImportCoursesButton />
            <ButtonLink to="/schule/stundenplan">Zum Stundenplan</ButtonLink>
          </div>
        </Card>
      </div>
    )

  const dayLabel = day === today ? 'Heute' : day === addDays(today, 1) ? 'Morgen' : formatDay(day)

  return (
    <div>
      <PageHeader title="Schule" subtitle={subtitle} />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card
          title={`${dayLabel}${slots.length ? ` · ${slots[0].start}–${slots[slots.length - 1].end}` : ''}`}
          icon="clock"
          className="lg:col-span-3"
          action={<ButtonLink to="/schule/stundenplan">Stundenplan</ButtonLink>}
        >
          {slots.length === 0 ? (
            <p className="text-sm text-slate-500">Kein Unterricht eingetragen.</p>
          ) : (
            <ol className="space-y-1">
              {slots.map((l) => {
                const s = subjMap.get(l.subjectId)
                const due = hw.filter((t) => t.courseId === l.subjectId && t.due && t.due <= day)
                const exam = exams.find((e) => e.date === day && e.courseId === l.subjectId)
                const isCur = current?.id === l.id
                const past = day === today && l.end <= nowStr
                return (
                  <li
                    key={l.id}
                    className={cx('flex items-start gap-3 rounded-xl px-3 py-2', isCur ? 'bg-brand-50 ring-1 ring-brand-200 dark:bg-brand-900/30 dark:ring-brand-800' : '', past && 'opacity-50')}
                  >
                    <div className="tabular w-12 shrink-0 text-xs text-slate-500">
                      {l.start}
                      <br />
                      {l.end}
                    </div>
                    <span className="mt-1 h-8 w-1 shrink-0 rounded-full" style={{ background: s?.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{s?.name}</span>
                        {isCur && <span className="text-[11px] font-semibold text-brand-600">läuft gerade</span>}
                        {next?.id === l.id && !current && <span className="text-[11px] text-slate-500">als Nächstes</span>}
                        {exam && <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">Klausur</span>}
                      </div>
                      <div className="text-xs text-slate-500">
                        {l.period}.{l.span > 1 && `/${l.period + l.span - 1}.`} Std.
                        {(l.room || s?.room) && ` · ${l.room || s?.room}`}
                        {s?.teacher && ` · ${s.teacher}`}
                      </div>
                      {due.map((t) => (
                        <div key={t.id} className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                          {t.category ?? 'Aufgabe'}: {t.title}
                        </div>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Klausuren" icon="calendar" action={<ButtonLink to="/schule/klausuren">Alle</ButtonLink>}>
            {exams.length === 0 ? (
              <p className="text-sm text-slate-500">Keine anstehenden Klausuren.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {exams.slice(0, 4).map((e) => {
                  const d = daysBetween(today, e.date)
                  return (
                    <li key={e.id} className="flex items-center gap-2">
                      <SubjectChip subject={e.courseId ? subjMap.get(e.courseId) : undefined} />
                      <span className="min-w-0 flex-1 truncate">{e.title}</span>
                      <span className={cx('tabular text-xs', d <= 3 ? 'font-semibold text-rose-600' : d <= 7 ? 'text-amber-600' : 'text-slate-500')}>
                        {d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} T.`}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          {openAbs.length > 0 && (
            <Card title="Entschuldigungen offen" icon="alert" action={<ButtonLink to="/schule/fehlzeiten">Fehlzeiten</ButtonLink>}>
              <ul className="space-y-1.5 text-sm">
                {openAbs.map((a) => {
                  const dl = excuseDeadline(a, ctx)
                  const left = daysBetween(today, dl)
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span>{a.from === a.to ? formatDay(a.from) : `${formatDay(a.from)} – ${formatDay(a.to)}`}</span>
                      <span className={cx('text-xs', left < 0 ? 'font-semibold text-rose-600' : left <= 2 ? 'text-amber-600' : 'text-slate-500')}>
                        bis {formatDay(dl)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
        </div>

        <Card title="Hausaufgaben" icon="checkSquare" className="lg:col-span-5" action={<ButtonLink to="/schule/hausaufgaben">Alle</ButtonLink>}>
          <HomeworkForm />
          {hw.length > 0 && (
            <ul className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">
              {[...hw]
                .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
                .slice(0, 8)
                .map((t) => (
                  <TaskRow key={t.id} task={t} showArea={false} onOpen={() => setOpen(t)} />
                ))}
            </ul>
          )}
          {hw.length > 8 && (
            <Link to="/schule/hausaufgaben" className="mt-1 block px-2 text-xs text-brand-600 hover:underline">
              + {hw.length - 8} weitere
            </Link>
          )}
        </Card>
      </div>
      {open && <TaskEditor task={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
