import { useMemo } from 'react'
import { Link } from 'react-router'
import { useKonzert } from '../../store/konzert'
import { useCore } from '../../store/core'
import { useStufe } from '../../store/stufe'
import { useAgenda, findConflicts } from '../../store/agenda'
import { actRisks, attendanceByPerson, cashSummary, euro, materialSummary, runOfShow } from '../../lib/konzert'
import { daysBetween, formatDate, formatDay, todayISO } from '../../lib/dates'
import { AreaDot } from '../../components/kit'
import { Icon, type IconName } from '../../components/Icon'
import { Callout, Card, Field, PageHeader, ProgressBar, TextInput, cx } from '../../components/ui'

export function KonzertUebersicht() {
  const info = useKonzert((s) => s.info)
  const setInfo = useKonzert((s) => s.setInfo)
  const acts = useKonzert((s) => s.acts)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const tickets = useKonzert((s) => s.tickets)
  const txns = useKonzert((s) => s.txns)
  const material = useKonzert((s) => s.material)
  const tasks = useCore((s) => s.tasks)
  const people = useStufe((s) => s.people)
  const agenda = useAgenda(false)
  const today = todayISO()

  const run = runOfShow(acts, info.startTime)
  const ready = acts.filter((a) => a.status === 'fertig').length
  const inProbe = acts.filter((a) => a.status === 'probe').length
  const att = [...attendanceByPerson(rehearsals).values()]
  const avgRate = att.length ? att.reduce((s, a) => s + (a.rate ?? 0), 0) / att.length : null
  const cash = cashSummary(tickets, txns)
  const mat = materialSummary(material)
  const kTasks = tasks.filter((t) => t.area === 'konzert')
  const openTasks = kTasks.filter((t) => t.status !== 'done')
  const overdue = openTasks.filter((t) => t.due && t.due < today)
  const next = rehearsals.filter((r) => r.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
  const days = info.date ? daysBetween(today, info.date) : null

  const warnings = useMemo(() => {
    const w: { text: string; href: string }[] = []
    for (const c of findConflicts(agenda).filter((c) => c.item.area === 'konzert' && c.item.date >= today))
      w.push({ text: `${c.item.title} am ${formatDay(c.item.date)} fällt auf einen Abiprüfungstag (${c.exam.title}).`, href: c.item.href ?? '/konzert/proben' })
    for (const r of actRisks(acts, rehearsals))
      w.push({
        text: `„${r.act.title}“: ${r.missing.map((m) => `${people.find((p) => p.id === m.personId)?.name ?? '?'} (${m.missed}/${m.of} gefehlt)`).join(', ')}`,
        href: '/konzert/proben?tab=auswertung',
      })
    const noPerf = acts.filter((a) => a.kind !== 'pause' && a.kind !== 'video' && a.performers.length === 0)
    if (noPerf.length) w.push({ text: `${noPerf.length} Programmpunkt${noPerf.length === 1 ? '' : 'e'} ohne Mitwirkende`, href: '/konzert/programm' })
    if (overdue.length) w.push({ text: `${overdue.length} überfällige Aufgabe${overdue.length === 1 ? '' : 'n'}`, href: '/konzert/aufgaben' })
    if (info.budget && cash.expenses > info.budget) w.push({ text: `Budget überschritten: ${euro(cash.expenses)} von ${euro(info.budget)} ausgegeben`, href: '/konzert/kasse' })
    if (info.capacity && cash.ticketCount > info.capacity) w.push({ text: `Mehr Tickets verkauft (${cash.ticketCount}) als Plätze (${info.capacity})`, href: '/konzert/kasse' })
    return w
  }, [agenda, acts, rehearsals, people, overdue.length, info, cash, today])

  return (
    <div>
      <PageHeader
        title={info.title || 'Abikonzert'}
        subtitle={info.date ? `${formatDate(info.date)} · ${info.startTime} Uhr${info.location ? ` · ${info.location}` : ''}` : 'Leg unten Datum und Ort fest – dann läuft der Countdown.'}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon="clock" label="Bis zum Konzert" value={days == null ? '–' : days < 0 ? 'vorbei' : days === 0 ? 'Heute!' : `${days} Tage`} />
        <Kpi icon="music" label="Programm" value={`${ready}/${acts.length} bereit`} sub={`${inProbe} in Probe · ${run.totalMin} min`} progress={acts.length ? ready / acts.length : 0} href="/konzert/programm" />
        <Kpi icon="mic" label="Nächste Probe" value={next ? formatDay(next.date) : '–'} sub={next ? `${next.start}${next.location ? ` · ${next.location}` : ''}` : 'keine geplant'} href={next ? `/konzert/proben?id=${next.id}` : '/konzert/proben'} />
        <Kpi icon="users" label="Anwesenheit" value={avgRate == null ? '–' : `${Math.round(avgRate * 100)} %`} sub={`${rehearsals.length} Proben`} href="/konzert/proben?tab=auswertung" />
        <Kpi icon="checkSquare" label="Aufgaben" value={`${openTasks.length} offen`} sub={`${kTasks.length - openTasks.length} erledigt`} progress={kTasks.length ? (kTasks.length - openTasks.length) / kTasks.length : 0} href="/konzert/aufgaben" />
        <Kpi icon="wallet" label="Kasse" value={euro(cash.balance)} sub={`${cash.ticketCount} Tickets${info.capacity ? ` / ${info.capacity} Plätze` : ''}`} href="/konzert/kasse" />
        <Kpi icon="package" label="Material" value={`${mat.ready}/${mat.total} da`} sub={mat.missing ? `${mat.missing} fehlen` : 'alles organisiert'} href="/konzert/material" />
        <Kpi icon="play" label="Konzerttag" value="Live-Modus" sub={`Ende ca. ${run.endTime}`} href="/konzert/live" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <h2 className="text-sm font-semibold">Hinweise</h2>
          {warnings.length === 0 ? (
            <Callout tone="green" icon="check">
              Keine Probleme erkannt.
            </Callout>
          ) : (
            warnings.map((w, i) => (
              <Link key={i} to={w.href} className="block">
                <Callout tone="amber" icon="alert">
                  {w.text}
                </Callout>
              </Link>
            ))
          )}
          <h2 className="pt-2 text-sm font-semibold">Ablauf (Kurzfassung)</h2>
          <Card bodyClass="p-2">
            {acts.length === 0 ? (
              <p className="px-2 py-4 text-sm text-slate-500">
                Noch kein Programm –{' '}
                <Link to="/konzert/programm" className="font-medium text-brand-600 hover:underline">
                  Nummern anlegen
                </Link>
              </p>
            ) : (
              <ol>
                {run.items.map((it) => (
                  <li key={it.act.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm">
                    <span className="tabular w-12 text-xs text-slate-500">{it.start}</span>
                    <span className={cx('size-2 rounded-full', it.act.status === 'fertig' ? 'bg-emerald-500' : it.act.status === 'probe' ? 'bg-amber-400' : 'bg-slate-300')} />
                    <span className="flex-1 truncate">{it.act.title}</span>
                    <span className="tabular text-xs text-slate-400">{it.act.durationMin} min</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
        <div className="lg:col-span-2">
          <Card title="Eckdaten" icon="settings">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Field label="Titel">
                  <TextInput value={info.title} onChange={(e) => setInfo({ title: e.target.value })} />
                </Field>
              </div>
              <Field label="Datum">
                <TextInput type="date" value={info.date ?? ''} onChange={(e) => setInfo({ date: e.target.value || null })} />
              </Field>
              <Field label="Beginn">
                <TextInput type="time" value={info.startTime} onChange={(e) => setInfo({ startTime: e.target.value || '19:00' })} />
              </Field>
              <div className="col-span-2">
                <Field label="Ort">
                  <TextInput value={info.location} onChange={(e) => setInfo({ location: e.target.value })} placeholder="z. B. Aula" />
                </Field>
              </div>
              <Field label="Ticketpreis (€)">
                <TextInput inputMode="decimal" value={info.ticketPrice ?? ''} onChange={(e) => setInfo({ ticketPrice: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) || 0 })} />
              </Field>
              <Field label="Plätze">
                <TextInput inputMode="numeric" value={info.capacity ?? ''} onChange={(e) => setInfo({ capacity: e.target.value === '' ? null : Number(e.target.value) || 0 })} />
              </Field>
              <Field label="Budget (€)">
                <TextInput inputMode="decimal" value={info.budget ?? ''} onChange={(e) => setInfo({ budget: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) || 0 })} />
              </Field>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <AreaDot area="konzert" className="size-1.5" /> Das Konzert erscheint automatisch im Kalender und auf der Heute-Seite.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Kpi({ icon, label, value, sub, href, progress }: { icon: IconName; label: string; value: string; sub?: string; href?: string; progress?: number }) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <Icon name={icon} className="size-3.5" /> {label}
      </div>
      <div className="tabular mt-1 text-xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="truncate text-[11px] text-slate-500">{sub}</div>}
      {progress != null && <ProgressBar className="mt-2 h-1" value={progress} color="var(--area-konzert)" />}
    </>
  )
  const cls = 'block rounded-2xl border border-slate-200/70 bg-white p-3.5 transition dark:border-slate-800/80 dark:bg-slate-900/70'
  return href ? (
    <Link to={href} className={cx(cls, 'hover:border-slate-300 dark:hover:border-slate-700')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
