import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useStore } from '../store/store'
import { useCore, type Task } from '../store/core'
import { useKonzert } from '../store/konzert'
import { useStufe } from '../store/stufe'
import { useAgenda, findConflicts, KIND_LABEL, type AgendaItem } from '../store/agenda'
import { simInputFrom, useDueCards } from '../store/derived'
import { simulate } from '../lib/abi-simulation'
import { fmtGrade } from '../lib/abi-calc'
import { actRisks, attendanceByPerson, cashSummary, euro, runOfShow } from '../lib/konzert'
import { activityStreak, minutesThisWeek } from '../lib/study'
import { addDays, daysBetween, formatDate, formatDay, formatMinutes, todayISO, weekStart } from '../lib/dates'
import { SUBJECTS } from '../content/subjects'
import { AreaDot } from '../components/kit'
import { QuickAdd, TaskEditor, TaskRow } from '../components/tasks'
import { Icon, type IconName } from '../components/Icon'
import { ProgressBar, cx } from '../components/ui'

export function Heute() {
  const name = useStore((s) => s.settings.name)
  const today = todayISO()
  const h = new Date().getHours()
  const greet = h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-slate-500">{formatDate(today)}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {greet}
          {name ? `, ${name}` : ''}.
        </h1>
        <Briefing />
      </header>

      <QuickAdd placeholder="Was steht an? z. B. „Probe Fr 17 Uhr @Aula“, „Plakate drucken morgen #konzert !“" />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <TodayFocus />
          <NextDays />
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Suggestions />
          <AbiTile />
          <KonzertTile />
          <WeekReview />
        </div>
      </div>
    </div>
  )
}

/** Ein Satz, der den Tag zusammenfasst. */
function Briefing() {
  const tasks = useCore((s) => s.tasks)
  const agenda = useAgenda(false)
  const today = todayISO()
  const due = tasks.filter((t) => t.status !== 'done' && t.due && t.due <= today).length
  const todayItems = agenda.filter((a) => a.date === today)
  const next = agenda.find((a) => a.date > today && (a.kind === 'abi' || a.kind === 'konzert' || a.kind === 'probe'))
  const parts: string[] = []
  parts.push(todayItems.length ? `Heute ${todayItems.length === 1 ? 'ein Termin' : `${todayItems.length} Termine`}` : 'Heute keine Termine')
  parts.push(due ? `${due} Aufgabe${due === 1 ? '' : 'n'} fällig` : 'nichts überfällig')
  if (next) parts.push(`als Nächstes: ${next.title} in ${daysBetween(today, next.date)} Tagen`)
  return <p className="mt-2 text-slate-500">{parts.join(' · ')}.</p>
}

function TodayFocus() {
  const tasks = useCore((s) => s.tasks)
  const agenda = useAgenda(false)
  const [open, setOpen] = useState<Task | null>(null)
  const today = todayISO()
  const dueTasks = tasks
    .filter((t) => t.status !== 'done' && t.due && t.due <= today)
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.priority - b.priority)
  const important = tasks.filter((t) => t.status !== 'done' && t.priority === 1 && (!t.due || t.due > today)).slice(0, 3)
  const items = agenda.filter((a) => a.date === today)
  const doneToday = tasks.filter((t) => t.doneAt === today).length

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Heute</h2>
        {doneToday > 0 && <span className="text-xs text-emerald-600">{doneToday} erledigt ✓</span>}
      </div>
      <div className="rounded-2xl border border-slate-200/70 bg-white p-2 dark:border-slate-800/80 dark:bg-slate-900/70">
        {items.length === 0 && dueTasks.length === 0 && important.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-slate-500">Nichts Dringendes – genieß den Tag oder plan voraus.</p>
        ) : (
          <>
            {items.length > 0 && (
              <ul className="mb-1">
                {items.map((a) => (
                  <AgendaLine key={a.id} item={a} />
                ))}
              </ul>
            )}
            <ul>
              {dueTasks.map((t) => (
                <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} />
              ))}
            </ul>
            {important.length > 0 && (
              <>
                <div className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">Wichtig, ohne Eile</div>
                <ul>
                  {important.map((t) => (
                    <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      {open && <TaskEditor task={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function AgendaLine({ item: a, showDate }: { item: AgendaItem; showDate?: boolean }) {
  const content = (
    <>
      <span className="tabular w-12 shrink-0 text-xs text-slate-500">{a.time ?? (showDate ? '' : 'ganztg.')}</span>
      <AreaDot area={a.area} />
      <span className={cx('min-w-0 flex-1 truncate text-sm', (a.kind === 'abi' || a.kind === 'konzert') && 'font-semibold')}>{a.title}</span>
      <span className="shrink-0 text-[11px] text-slate-400">
        {KIND_LABEL[a.kind]}
        {a.location ? ` · ${a.location}` : ''}
      </span>
    </>
  )
  const cls = 'flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50'
  return <li>{a.href ? <Link to={a.href} className={cls}>{content}</Link> : <div className={cls}>{content}</div>}</li>
}

function NextDays() {
  const agenda = useAgenda(true)
  const today = todayISO()
  const days = useMemo(() => {
    const out: { date: string; items: AgendaItem[] }[] = []
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, i)
      const items = agenda.filter((a) => a.date === d)
      if (items.length) out.push({ date: d, items })
    }
    return out
  }, [agenda, today])
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Die nächsten 7 Tage</h2>
        <Link to="/kalender" className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white">
          Kalender →
        </Link>
      </div>
      <div className="rounded-2xl border border-slate-200/70 bg-white p-2 dark:border-slate-800/80 dark:bg-slate-900/70">
        {days.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-slate-500">Eine ruhige Woche.</p>
        ) : (
          days.map((d) => (
            <div key={d.date} className="py-1">
              <div className="px-2 pt-1 text-[11px] font-semibold text-slate-500">{formatDay(d.date)}</div>
              <ul>
                {d.items.map((a) => (
                  <AgendaLine key={a.id} item={a} showDate />
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

/** „Als Nächstes“: Hinweise aus allen Bereichen, nach Dringlichkeit sortiert. */
function Suggestions() {
  const tasks = useCore((s) => s.tasks)
  const agenda = useAgenda(false)
  const { review } = useDueCards('all')
  const topics = useStore((s) => s.topics)
  const acts = useKonzert((s) => s.acts)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const people = useStufe((s) => s.people)
  const backupAt = useStore((s) => s.meta.lastBackupAt)
  const examDates = useStore((s) => s.settings.examDates)
  const today = todayISO()

  const list = useMemo(() => {
    const out: { icon: IconName; text: string; href: string; tone?: 'warn' | 'bad'; w: number }[] = []
    const overdue = tasks.filter((t) => t.status !== 'done' && t.due && t.due < today)
    if (overdue.length) out.push({ icon: 'alert', text: `${overdue.length} überfällige Aufgabe${overdue.length === 1 ? '' : 'n'} erledigen oder verschieben`, href: '/aufgaben', tone: 'bad', w: 100 })
    for (const c of findConflicts(agenda).slice(0, 2))
      out.push({ icon: 'alert', text: `${c.item.title} am ${formatDay(c.item.date)} – an dem Tag ist ${c.exam.title.replace(/ \(.*\)/, '')}`, href: c.item.href ?? '/kalender', tone: 'bad', w: 95 })
    const nextRehearsal = rehearsals.filter((r) => r.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
    if (nextRehearsal) {
      const d = daysBetween(today, nextRehearsal.date)
      if (d <= 1) out.push({ icon: 'mic', text: `${nextRehearsal.title} ${d === 0 ? 'heute' : 'morgen'} um ${nextRehearsal.start}${nextRehearsal.location ? ` · ${nextRehearsal.location}` : ''}`, href: `/konzert/proben?id=${nextRehearsal.id}`, w: 90 })
    }
    const pastNoAtt = rehearsals.filter((r) => r.date < today && Object.keys(r.attendance).length === 0)
    if (pastNoAtt.length) out.push({ icon: 'users', text: `Anwesenheit für ${pastNoAtt.length} vergangene Probe${pastNoAtt.length === 1 ? '' : 'n'} nachtragen`, href: `/konzert/proben?id=${pastNoAtt[0].id}`, tone: 'warn', w: 70 })
    for (const r of actRisks(acts, rehearsals).slice(0, 1)) {
      const names = r.missing.map((m) => people.find((p) => p.id === m.personId)?.name ?? '?').join(', ')
      out.push({ icon: 'alert', text: `„${r.act.title}“: ${names} fehlte oft bei den Proben`, href: '/konzert/proben?tab=auswertung', tone: 'warn', w: 65 })
    }
    if (review.length) out.push({ icon: 'cards', text: `${review.length} Karteikarten sind fällig (~${Math.max(1, Math.round(review.length * 0.4))} min)`, href: '/karteikarten', w: 60 })
    const nearest = SUBJECTS.map((s) => ({ s, d: daysBetween(today, examDates[s.id]) }))
      .filter((x) => x.d >= 0)
      .sort((a, b) => a.d - b.d)[0]
    if (nearest && nearest.d <= 120) {
      const open = Object.entries(topics).filter(([, p]) => p.status !== 'sicher').length
      out.push({ icon: 'map', text: `${nearest.s.name} ist in ${nearest.d} Tagen dran${open ? ` – ${open} Themen noch nicht sicher` : ''}`, href: '/lernplan?ansicht=wochenplan', w: 55 })
    }
    const days = backupAt ? Math.floor((Date.now() - new Date(backupAt).getTime()) / 86400000) : null
    if (days == null || days > 7) out.push({ icon: 'shield', text: days == null ? 'Noch kein Backup – einmal sichern' : `Letztes Backup vor ${days} Tagen`, href: '/einstellungen', w: 30 })
    return out.sort((a, b) => b.w - a.w).slice(0, 5)
  }, [tasks, agenda, review, topics, acts, rehearsals, people, backupAt, examDates, today])

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Als Nächstes</h2>
      <div className="rounded-2xl border border-slate-200/70 bg-white p-2 dark:border-slate-800/80 dark:bg-slate-900/70">
        {list.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-slate-500">Alles im Griff ✨</p>
        ) : (
          <ul>
            {list.map((s, i) => (
              <li key={i}>
                <Link to={s.href} className="flex items-start gap-3 rounded-lg px-2 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <Icon
                    name={s.icon}
                    className={cx('mt-0.5 size-4 shrink-0', s.tone === 'bad' ? 'text-rose-500' : s.tone === 'warn' ? 'text-amber-500' : 'text-slate-400')}
                  />
                  <span className="flex-1">{s.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Tile({ area, title, href, children }: { area: 'abi' | 'konzert'; title: string; href: string; children: React.ReactNode }) {
  return (
    <Link
      to={href}
      className="block rounded-2xl border border-slate-200/70 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-900/70 dark:hover:border-slate-700"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500">
        <AreaDot area={area} /> {title}
        <Icon name="chevronRight" className="ml-auto size-3.5 opacity-50" />
      </div>
      {children}
    </Link>
  )
}

function AbiTile() {
  const courses = useStore((s) => s.courses)
  const exams = useStore((s) => s.exams)
  const simulation = useStore((s) => s.simulation)
  const blockI = useStore((s) => s.blockI)
  const bll = useStore((s) => s.bll)
  const mode = useStore((s) => s.settings.roundingMode)
  const examDates = useStore((s) => s.settings.examDates)
  const sessions = useStore((s) => s.sessions)
  const { review } = useDueCards('all')
  const today = todayISO()
  const r = useMemo(() => simulate(simInputFrom({ courses, exams, simulation, blockI, bll }), mode), [courses, exams, simulation, blockI, bll, mode])
  const known = courses.some((c) => Object.values(c.semesters).some((s) => s.points != null))
  const first = Object.values(examDates).filter((d) => d >= today).sort()[0]
  return (
    <Tile area="abi" title="Abi 2027" href="/abi">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-4xl font-semibold tracking-tight">{known ? fmtGrade(r.grade) : '–'}</div>
          <div className="text-xs text-slate-500">{known ? `Prognose · rechnerisch ${fmtGrade(r.computed)}` : 'Noten eintragen für eine Prognose'}</div>
        </div>
        {first && (
          <div className="text-right">
            <div className="tabular text-2xl font-semibold">{daysBetween(today, first)}</div>
            <div className="text-xs text-slate-500">Tage bis zur 1. Prüfung</div>
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-slate-500">
        <span>{review.length} Karten fällig</span>
        <span>{formatMinutes(minutesThisWeek(sessions, today))} gelernt diese Woche</span>
      </div>
    </Tile>
  )
}

function KonzertTile() {
  const info = useKonzert((s) => s.info)
  const acts = useKonzert((s) => s.acts)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const tickets = useKonzert((s) => s.tickets)
  const txns = useKonzert((s) => s.txns)
  const tasks = useCore((s) => s.tasks)
  const today = todayISO()
  const ready = acts.filter((a) => a.status === 'fertig').length
  const next = rehearsals.filter((r) => r.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
  const open = tasks.filter((t) => t.area === 'konzert' && t.status !== 'done').length
  const att = [...attendanceByPerson(rehearsals).values()]
  const avgRate = att.length ? att.reduce((s, a) => s + (a.rate ?? 0), 0) / att.length : null
  const run = runOfShow(acts, info.startTime)
  const cash = cashSummary(tickets, txns)
  return (
    <Tile area="konzert" title={info.title || 'Abikonzert'} href="/konzert">
      {acts.length === 0 && !info.date ? (
        <p className="text-sm text-slate-500">Noch nichts geplant – leg Datum, Programm und Proben an.</p>
      ) : (
        <>
          <div className="flex items-end justify-between">
            <div>
              <div className="tabular text-2xl font-semibold">
                {ready}/{acts.length}
              </div>
              <div className="text-xs text-slate-500">Nummern bühnenreif · {run.totalMin} min</div>
            </div>
            {info.date && (
              <div className="text-right">
                <div className="tabular text-2xl font-semibold">{Math.max(0, daysBetween(today, info.date))}</div>
                <div className="text-xs text-slate-500">Tage bis zum Konzert</div>
              </div>
            )}
          </div>
          <ProgressBar className="mt-3" value={acts.length ? ready / acts.length : 0} color="var(--area-konzert)" />
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {next && <span>Probe {formatDay(next.date)} {next.start}</span>}
            <span>{open} offene Aufgaben</span>
            {avgRate != null && <span>Ø {Math.round(avgRate * 100)} % Anwesenheit</span>}
            {(cash.income > 0 || cash.expenses > 0) && <span>Kasse {euro(cash.balance)}</span>}
          </div>
        </>
      )}
    </Tile>
  )
}

function WeekReview() {
  const tasks = useCore((s) => s.tasks)
  const sessions = useStore((s) => s.sessions)
  const cardStates = useStore((s) => s.cardStates)
  const quizRuns = useStore((s) => s.quizRuns)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const today = todayISO()
  const ws = weekStart(today)
  const done = tasks.filter((t) => t.doneAt && t.doneAt >= ws).length
  const minutes = minutesThisWeek(sessions, today)
  const probes = rehearsals.filter((r) => r.date >= ws && r.date <= today).length
  const streak = activityStreak({ sessions, cardStates, quizRuns }, today)
  const stats: [string, string][] = [
    ['Aufgaben erledigt', String(done)],
    ['Lernzeit', formatMinutes(minutes)],
    ['Proben', String(probes)],
    ['Lernserie', `${streak} Tage`],
  ]
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Diese Woche</h2>
      <div className="grid grid-cols-2 gap-2">
        {stats.map(([l, v]) => (
          <div key={l} className="rounded-xl border border-slate-200/70 bg-white px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/70">
            <div className="tabular text-lg font-semibold">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
    </section>
  )
}
