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
import { useSchule } from '../store/schule'
import { useLeben } from '../store/leben'
import { currentLesson, excuseDeadline, freeWindows, holidayOn, lessonsOn, nextSchoolDay } from '../lib/schule'
import { habitStreak, hasJournal, isDone, isScheduled, promptFor, weekCount } from '../lib/habits'
import { useSubjectMap, useTimetable } from '../components/schule'
import { HabitToggle, MOODS, moodColor } from '../components/leben'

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
          <SchoolStrip />
          <NextDays />
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Suggestions />
          <MeTile />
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
  const ctx = useTimetable()
  const slots = lessonsOn(today, ctx)
  const parts: string[] = []
  if (slots.length) parts.push(`Schule ${slots[0].start}–${slots[slots.length - 1].end}`)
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
  const events = useCore((s) => s.events)
  const absences = useSchule((s) => s.absences)
  const habits = useLeben((s) => s.habits)
  const habitLog = useLeben((s) => s.habitLog)
  const inboxCount = useLeben((s) => s.notes.filter((n) => n.inbox).length)
  const ctx = useTimetable()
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
    // Schule: Entschuldigungen mit Frist, Klausuren ohne Lernplan
    for (const a of absences.filter((x) => x.status === 'offen')) {
      const d = daysBetween(today, excuseDeadline(a, ctx))
      if (d <= 3)
        out.push({
          icon: 'alert',
          text: d < 0 ? `Entschuldigung für ${formatDay(a.from)} ist seit ${-d} Tag${d === -1 ? '' : 'en'} überfällig` : `Entschuldigung für ${formatDay(a.from)} abgeben – ${d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`} Frist`,
          href: '/schule/fehlzeiten',
          tone: d <= 1 ? 'bad' : 'warn',
          w: 92,
        })
    }
    for (const e of events.filter((x) => x.type === 'klausur' && x.date >= today && daysBetween(today, x.date) <= 7)) {
      const d = daysBetween(today, e.date)
      if (!tasks.some((t) => t.eventId === e.id))
        out.push({ icon: 'calendar', text: `${e.title} ${d === 0 ? 'heute' : d === 1 ? 'morgen' : `in ${d} Tagen`} – noch kein Lernplan`, href: '/schule/klausuren', tone: d <= 2 ? 'warn' : undefined, w: 85 })
    }
    // Gewohnheiten: Serie in Gefahr (abends)
    if (new Date().getHours() >= 18) {
      const risk = habits
        .filter((h) => !h.archived && h.schedule.kind !== 'weekly' && isScheduled(h, today) && !isDone(h, habitLog, today))
        .map((h) => ({ h, n: habitStreak(h, habitLog, today) }))
        .filter((x) => x.n >= 3)
        .sort((a, b) => b.n - a.n)[0]
      if (risk) out.push({ icon: 'flame', text: `${risk.h.emoji} ${risk.h.name}: Serie von ${risk.n} Tagen – heute noch abhaken`, href: '/gewohnheiten', tone: 'warn', w: 75 })
    }
    if (inboxCount >= 5) out.push({ icon: 'inbox', text: `${inboxCount} Ideen in der Inbox – kurz sortieren`, href: '/notizen?ansicht=inbox', w: 40 })
    if (review.length) out.push({ icon: 'cards', text: `${review.length} Karteikarten sind fällig (~${Math.max(1, Math.round(review.length * 0.4))} min)`, href: '/karteikarten', w: 60 })
    const nearest = SUBJECTS.map((s) => ({ s, d: daysBetween(today, examDates[s.id]) }))
      .filter((x) => x.d >= 0)
      .sort((a, b) => a.d - b.d)[0]
    if (nearest && nearest.d <= 120) {
      const open = Object.entries(topics).filter(([, p]) => p.status !== 'sicher').length
      out.push({ icon: 'map', text: `${nearest.s.name} ist in ${nearest.d} Tagen dran${open ? ` – ${open} Themen noch nicht sicher` : ''}`, href: '/lernplan?ansicht=wochenplan', w: 55 })
      // Lernblock im nächsten freien Zeitfenster (nach der Schule, ohne Termine)
      const now = new Date()
      const nowStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const busy = [
        ...lessonsOn(today, ctx).map((l) => ({ start: l.start, end: l.end })),
        ...agenda.filter((a) => a.date === today && a.time).map((a) => ({ start: a.time!, end: a.endTime || addMinutes(a.time!, 90) })),
      ]
      const from = nowStr > '14:00' ? nowStr : '14:00'
      const win = from < '20:15' ? freeWindows(busy, from, '21:00', 60)[0] : undefined
      if (win) out.push({ icon: 'timer', text: `Frei von ${win.start} bis ${win.end} – Zeit für einen Lernblock ${nearest.s.name}`, href: `/timer?fach=${nearest.s.id}`, w: 50 })
    }
    const days = backupAt ? Math.floor((Date.now() - new Date(backupAt).getTime()) / 86400000) : null
    if (days == null || days > 7) out.push({ icon: 'shield', text: days == null ? 'Noch kein Backup – einmal sichern' : `Letztes Backup vor ${days} Tagen`, href: '/einstellungen', w: 30 })
    return out.sort((a, b) => b.w - a.w).slice(0, 5)
  }, [tasks, agenda, review, topics, acts, rehearsals, people, backupAt, examDates, events, absences, habits, habitLog, inboxCount, ctx, today])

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
  const habits = useLeben((s) => s.habits)
  const habitLog = useLeben((s) => s.habitLog)
  const checks = useLeben((s) => s.days)
  const weekDays = Array.from({ length: daysBetween(ws, today) + 1 }, (_, i) => addDays(ws, i))
  let planned = 0
  let hit = 0
  for (const h of habits.filter((x) => !x.archived)) {
    if (h.schedule.kind === 'weekly') {
      planned += h.schedule.times
      hit += Math.min(h.schedule.times, weekCount(h, habitLog, today))
    } else
      for (const d of weekDays)
        if (d >= h.createdAt && isScheduled(h, d)) {
          planned++
          if (isDone(h, habitLog, d)) hit++
        }
  }
  const moods = weekDays.map((d) => checks[d]?.mood).filter((m): m is number => !!m)
  const avgMood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null
  const stats: [string, string][] = [
    ['Aufgaben erledigt', String(done)],
    ['Lernzeit', formatMinutes(minutes)],
    ['Proben', String(probes)],
    ['Lernserie', `${streak} Tage`],
  ]
  if (planned) stats.push(['Gewohnheiten', `${Math.round((hit / planned) * 100)} %`])
  if (avgMood != null) stats.push(['Stimmung Ø', `${MOODS[Math.round(avgMood) - 1].emoji} ${avgMood.toLocaleString('de-DE', { maximumFractionDigits: 1 })}`])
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

function addMinutes(t: string, m: number) {
  const [h, mm] = t.split(':').map(Number)
  const x = Math.min(23 * 60 + 59, h * 60 + mm + m)
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}

/** Stundenplan von heute (oder vom nächsten Schultag, wenn die Schule vorbei ist). */
function SchoolStrip() {
  const ctx = useTimetable()
  const subjects = useSubjectMap()
  const tasks = useCore((s) => s.tasks)
  const today = todayISO()
  const now = new Date()
  const nowStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  if (!ctx.lessons.length) return null
  let day = today
  let slots = lessonsOn(today, ctx)
  if (!slots.length || slots[slots.length - 1].end <= nowStr) {
    day = nextSchoolDay(today, ctx.holidays)
    slots = lessonsOn(day, ctx)
  }
  const holiday = holidayOn(today, ctx.holidays)
  if (!slots.length) return null
  const { current, next } = day === today ? currentLesson(slots, nowStr) : { current: null, next: null }
  const homework = new Set(tasks.filter((t) => t.status !== 'done' && t.area === 'schule' && t.due === day && t.courseId).map((t) => t.courseId!))
  const label = day === today ? 'Schule heute' : day === addDays(today, 1) ? 'Schule morgen' : `Schule ${formatDay(day)}`
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">
          {label}
          {holiday && day !== today && <span className="ml-2 text-xs font-normal text-slate-500">· {holiday.label}</span>}
        </h2>
        <Link to="/schule" className="text-xs text-slate-500 hover:underline">
          Stundenplan
        </Link>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {slots.map((l) => {
          const sub = subjects.get(l.subjectId)
          const isNow = current?.id === l.id
          const isNext = !current && next?.id === l.id
          const past = day === today && l.end <= nowStr
          return (
            <Link
              key={l.id}
              to="/schule"
              className={cx(
                'relative min-w-24 shrink-0 rounded-xl border bg-white px-2.5 py-2 dark:bg-slate-900/70',
                isNow ? 'border-slate-900 dark:border-white' : 'border-slate-200/70 dark:border-slate-800/80',
                past && 'opacity-50',
              )}
            >
              <div className="flex items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ background: sub?.color ?? 'var(--cat-other)' }} />
                <span className="truncate text-sm font-medium">{sub?.short || sub?.name || '?'}</span>
                {homework.has(l.subjectId) && <Icon name="checkSquare" className="size-3.5 text-amber-500" aria-label="Hausaufgabe fällig" />}
              </div>
              <div className="tabular mt-0.5 text-[11px] text-slate-500">
                {l.start}
                {l.room || sub?.room ? ` · ${l.room || sub?.room}` : ''}
              </div>
              {(isNow || isNext) && <div className="mt-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200">{isNow ? 'jetzt' : 'als Nächstes'}</div>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

/** Gewohnheiten von heute zum Abhaken, Stimmung mit einem Klick, Tagesfrage. */
function MeTile() {
  const habits = useLeben((s) => s.habits)
  const log = useLeben((s) => s.habitLog)
  const day = useLeben((s) => s.days[todayISO()])
  const setDay = useLeben((s) => s.setDay)
  const journal = useLeben((s) => s.journal[todayISO()])
  const today = todayISO()
  const due = habits.filter((h) => !h.archived && isScheduled(h, today) && (h.schedule.kind !== 'weekly' || weekCount(h, log, today) < h.schedule.times || isDone(h, log, today)))
  const done = due.filter((h) => isDone(h, log, today)).length
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-4 dark:border-slate-800/80 dark:bg-slate-900/70">
      <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500">
        <AreaDot area="privat" /> Ich
        {due.length > 0 && (
          <span className="tabular ml-auto">
            {done}/{due.length} Gewohnheiten
          </span>
        )}
      </div>
      <div className="mb-3">
        <div className="mb-1 text-sm">Wie geht’s dir?</div>
        <div className="flex justify-between gap-0.5">
          {MOODS.map((m) => (
            <button
              key={m.v}
              onClick={() => setDay(today, { mood: day?.mood === m.v ? undefined : m.v })}
              title={m.label}
              aria-label={`Stimmung: ${m.label}`}
              aria-pressed={day?.mood === m.v}
              className={cx('flex h-9 flex-1 items-center justify-center rounded-lg text-lg transition', day?.mood === m.v ? 'scale-110' : 'opacity-50 grayscale hover:opacity-100 hover:grayscale-0')}
              style={day?.mood === m.v ? { background: `color-mix(in srgb, ${moodColor(m.v)} 30%, transparent)` } : undefined}
            >
              {m.emoji}
            </button>
          ))}
        </div>
      </div>
      {due.length > 0 ? (
        <ul className="space-y-1.5">
          {due.slice(0, 6).map((h) => (
            <li key={h.id} className="flex min-h-8 items-center gap-2">
              <span className={cx('min-w-0 flex-1 truncate text-sm', isDone(h, log, today) && 'text-slate-400 line-through')}>
                {h.emoji} {h.name}
              </span>
              {habitStreak(h, log, today) > 1 && (
                <span className="tabular flex items-center gap-0.5 text-xs text-orange-600 dark:text-orange-400" title={h.schedule.kind === 'weekly' ? 'Wochen in Folge' : 'Tage in Folge'}>
                  <Icon name="flame" className="size-3.5" />
                  {habitStreak(h, log, today)}
                </span>
              )}
              <HabitToggle habit={h} date={today} size="sm" />
            </li>
          ))}
        </ul>
      ) : (
        <Link to="/gewohnheiten" className="block text-sm text-slate-500 hover:underline">
          {habits.length ? 'Heute keine Gewohnheit geplant.' : 'Gewohnheiten anlegen – Sport, Lesen, Üben … →'}
        </Link>
      )}
      <Link to="/journal" className="mt-3 block rounded-xl bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800">
        <span className="block text-[11px] font-medium text-slate-500">{hasJournal(journal) ? 'Journal ✓ – weiterschreiben' : 'Frage des Tages'}</span>
        {journal?.prompt || promptFor(today)}
      </Link>
    </section>
  )
}
