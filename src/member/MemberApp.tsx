/**
 * Ansicht für Mitglieder: nur die freigegebenen Auszüge (Programm, Proben, eigene Aufgaben …).
 * Wird auch vom Admin als Vorschau genutzt – dann aus den lokalen Daten berechnet.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { Toaster, useToast } from '../components/kit'
import { Badge, Button, Card, EmptyState, Field, PageHeader, TextInput, cx } from '../components/ui'
import { useApplyTheme } from '../components/Layout'
import {
  MemberCtx,
  canView,
  loadMemberData,
  personalOf,
  respondRemote,
  responseOf,
  restoreMemberCache,
  sharedOf,
  useMember,
  useMemberData,
  type MemberView,
} from '../lib/member'
import type { MaterialPayload, MeinPayload, MeineAufgabenPayload, ProbenPayload, ProgrammPayload, SharedTask, TeamPayload } from '../lib/share'
import { PERMISSIONS, PERMISSION_BY_ID, type PermissionId } from '../lib/permissions'
import { refreshMe, signOut, useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { ACT_KINDS, ACT_STATUS, ATTENDANCE, type ActKind, type ActStatus } from '../store/konzert'
import { daysBetween, formatDate, formatDay, todayISO } from '../lib/dates'

// ------------------------------------------------------------------ Einstieg

/** Echte Mitglieder: Daten aus Supabase (mit Offline-Zwischenspeicher). */
export function MemberApp() {
  const me = useAuth((s) => s.me)!
  const data = useMemberData()
  useEffect(() => {
    restoreMemberCache(me.userId)
    void loadMemberData(me.userId)
    const onVis = () => document.visibilityState === 'visible' && void loadMemberData(me.userId)
    const id = setInterval(() => void loadMemberData(me.userId), 60000)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onVis)
    }
  }, [me.userId])
  const view: MemberView = {
    ...data,
    name: me.displayName,
    role: me.role,
    permissions: me.permissions,
    preview: false,
    refresh: () => void loadMemberData(me.userId),
    respond: (kind, target, value) => respondRemote(me.userId, kind, target, value),
  }
  return (
    <MemberCtx.Provider value={view}>
      <MemberRoutes base="" />
    </MemberCtx.Provider>
  )
}

export function MemberRoutes({ base }: { base: string }) {
  const v = useMember()
  const home = base || '/'
  const guard = (p: PermissionId, el: ReactNode) => (canView(v, p) ? el : <Navigate to={home} replace />)
  return (
    <MemberShell base={base}>
      <Routes>
        <Route index element={<MStart base={base} />} />
        <Route path="programm" element={guard('konzert.programm', <MProgramm />)} />
        <Route path="proben" element={guard('konzert.proben', <MProben />)} />
        <Route path="aufgaben" element={guard('konzert.aufgaben', <MAufgaben />)} />
        <Route path="team" element={guard('konzert.team', <MTeam />)} />
        <Route path="material" element={guard('konzert.material', <MMaterial />)} />
        <Route path="konto" element={<MKonto />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </MemberShell>
  )
}

// ------------------------------------------------------------------ Rahmen

interface MNav {
  to: string
  label: string
  icon: IconName
  perm?: PermissionId
}

function MemberShell({ base, children }: { base: string; children: ReactNode }) {
  useApplyTheme()
  const v = useMember()
  const nav: MNav[] = [
    { to: base || '/', label: 'Start', icon: 'home' },
    { to: `${base}/programm`, label: 'Programm', icon: 'list', perm: 'konzert.programm' },
    { to: `${base}/proben`, label: 'Proben', icon: 'mic', perm: 'konzert.proben' },
    { to: `${base}/aufgaben`, label: 'Meine Aufgaben', icon: 'checkSquare', perm: 'konzert.aufgaben' },
    { to: `${base}/team`, label: 'Alle Aufgaben', icon: 'users', perm: 'konzert.team' },
    { to: `${base}/material`, label: 'Material', icon: 'package', perm: 'konzert.material' },
  ]
  const items = nav.filter((n) => !n.perm || canView(v, n.perm))
  return (
    <div className="min-h-dvh">
      <Toaster />
      {v.preview && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
          Vorschau: so sieht es {v.role ? `die Rolle „${v.role}“` : 'ein Mitglied'}
          {v.name ? ` (${v.name})` : ''}. Rückmeldungen werden hier nicht gespeichert.{' '}
          <NavLink to="/mitglieder" className="font-semibold underline">
            Vorschau beenden
          </NavLink>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 pt-3 pb-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <Icon name="compass" className="size-[18px]" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="font-semibold tracking-tight">Kompass</div>
            <div className="truncate text-[11px] text-slate-500">Abikonzert · {v.role ?? 'Mitglied'}</div>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <SyncHint />
            <NavLink
              to={`${base}/konto`}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium',
                  isActive ? 'bg-slate-900/[0.06] dark:bg-white/10' : 'text-slate-600 hover:bg-slate-900/[0.04] dark:text-slate-300 dark:hover:bg-white/5',
                )
              }
            >
              <Icon name="user" className="size-4" />
              <span className="hidden max-w-36 truncate sm:inline">{v.name || 'Konto'}</span>
            </NavLink>
          </div>
        </div>
        <nav className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-3 pb-2" aria-label="Bereiche">
          {items.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === (base || '/')}
              className={({ isActive }) =>
                cx(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-900/[0.05] dark:text-slate-300 dark:hover:bg-white/10',
                )
              }
            >
              <Icon name={n.icon} className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 py-6">{children}</main>
    </div>
  )
}

function SyncHint() {
  const v = useMember()
  if (v.preview) return null
  if (v.error)
    return (
      <button onClick={v.refresh} className="rounded-lg px-2 py-1 text-[11px] text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/30" title="Erneut laden">
        {v.error}
      </button>
    )
  return <Button variant="ghost" size="sm" icon="reset" aria-label="Aktualisieren" title="Aktualisieren" onClick={v.refresh} disabled={v.loading} />
}

// ------------------------------------------------------------------ Hilfen

const timeRange = (start: string, end: string) => (start ? `${start}${end ? `–${end}` : ''} Uhr` : '')

function untilText(date: string) {
  const d = daysBetween(todayISO(), date)
  if (d === 0) return 'heute'
  if (d === 1) return 'morgen'
  if (d > 1) return `in ${d} Tagen`
  if (d === -1) return 'gestern'
  return `vor ${-d} Tagen`
}

function NotShared({ what }: { what: string }) {
  return (
    <Card>
      <EmptyState icon="info" title={`${what} ist noch nicht freigegeben`}>
        Sobald es Neuigkeiten gibt, erscheinen sie hier automatisch.
      </EmptyState>
    </Card>
  )
}

/** Aufgabe erledigt? Die eigene, neuere Rückmeldung gewinnt bis der Admin sie übernommen hat. */
function taskDone(v: MemberView, t: SharedTask, publishedAt: string | undefined) {
  const r = responseOf(v, 'task', t.id)
  if (r && typeof r.value.done === 'boolean' && (!publishedAt || r.updated_at > publishedAt)) return r.value.done
  return t.status === 'done'
}

// ------------------------------------------------------------------ Start

function MStart({ base }: { base: string }) {
  const v = useMember()
  const toast = useToast((s) => s.show)
  const programm = sharedOf<ProgrammPayload>(v, 'konzert.programm')
  const proben = sharedOf<ProbenPayload>(v, 'konzert.proben')
  const mine = personalOf<MeineAufgabenPayload>(v, 'konzert.aufgaben')
  const mein = personalOf<MeinPayload>(v, 'konzert.mein')
  const info = programm?.info ?? proben?.info
  const today = todayISO()
  const next = proben?.rehearsals.find((r) => r.date >= today)
  const open = (mine?.tasks ?? []).filter((t) => !taskDone(v, t, v.personal['konzert.aufgaben']?.updatedAt))
  const nothing = !v.permissions.length

  return (
    <div className="space-y-5">
      <PageHeader title={`Hallo${v.name ? ` ${v.name.split(' ')[0]}` : ''}!`} subtitle={info?.title ? `${info.title}${info.date ? ` · ${formatDate(info.date)}` : ''}` : 'Abikonzert'} />
      {nothing && (
        <Card>
          <EmptyState icon="shield" title="Dir ist noch nichts freigegeben">
            Dein Zugang ist eingerichtet. Sobald dir eine Rolle zugewiesen wird, siehst du hier Programm, Proben oder deine Aufgaben.
          </EmptyState>
        </Card>
      )}
      {info?.date && (
        <div className="rounded-2xl bg-slate-900 p-5 text-white dark:bg-white dark:text-slate-900">
          <div className="text-xs opacity-70">{info.title || 'Abikonzert'}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-3xl font-bold tracking-tight">{untilText(info.date)}</span>
            <span className="text-sm opacity-80">
              {formatDate(info.date)}
              {info.startTime ? ` · ${info.startTime} Uhr` : ''}
              {info.location ? ` · ${info.location}` : ''}
            </span>
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {canView(v, 'konzert.proben') && (
          <Card title="Nächste Probe" icon="mic" action={<NavLink to={`${base}/proben`} className="text-xs font-medium text-brand-600">Alle Proben</NavLink>}>
            {next ? (
              <div className="space-y-3">
                <div>
                  <div className="font-semibold">{next.title || 'Probe'}</div>
                  <div className="text-sm text-slate-500">
                    {formatDay(next.date)} ({untilText(next.date)}) · {timeRange(next.start, next.end)}
                    {next.location ? ` · ${next.location}` : ''}
                  </div>
                  {mein?.rehearsals.some((r) => r.id === next.id && r.invited) && (
                    <Badge tone="brand" className="mt-1.5">
                      Du bist eingeplant
                    </Badge>
                  )}
                </div>
                <Rsvp id={next.id} />
              </div>
            ) : (
              <p className="text-sm text-slate-500">Gerade ist keine Probe geplant.</p>
            )}
          </Card>
        )}
        {canView(v, 'konzert.aufgaben') && (
          <Card title="Deine offenen Aufgaben" icon="checkSquare" action={<NavLink to={`${base}/aufgaben`} className="text-xs font-medium text-brand-600">Alle anzeigen</NavLink>}>
            {open.length ? (
              <ul className="space-y-1">
                {open.slice(0, 4).map((t) => (
                  <TaskRow
                    key={t.id}
                    t={t}
                    done={false}
                    onToggle={async (done) => {
                      if (v.preview) return toast('Nur Vorschau – nichts gespeichert')
                      toast((await v.respond('task', t.id, { done })) ? 'Erledigt – danke!' : 'Konnte nicht speichern – bist du online?')
                    }}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">{mine ? 'Alles erledigt – stark!' : 'Dir sind keine Aufgaben zugewiesen.'}</p>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Programm

function MProgramm() {
  const v = useMember()
  const p = sharedOf<ProgrammPayload>(v, 'konzert.programm')
  if (!p) return <NotShared what="Das Programm" />
  return (
    <div className="space-y-5">
      <PageHeader
        title="Programm"
        subtitle={[p.info.title, p.info.date && formatDate(p.info.date), p.info.startTime && `Beginn ${p.info.startTime} Uhr`, p.info.location].filter(Boolean).join(' · ')}
      />
      {p.items.length === 0 ? (
        <NotShared what="Der Ablauf" />
      ) : (
        <Card bodyClass="p-0">
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {p.items.map((it, i) => (
              <li key={it.id} className="flex gap-4 px-4 py-3">
                <div className="tabular w-14 shrink-0 pt-0.5 text-sm font-semibold">{it.start}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-400">{i + 1}.</span>
                    <span className="font-medium">{it.title || 'Ohne Titel'}</span>
                    <Badge>{ACT_KINDS[it.kind as ActKind] ?? it.kind}</Badge>
                    {it.kind !== 'pause' && <Badge tone={it.status === 'fertig' ? 'green' : it.status === 'probe' ? 'blue' : 'slate'}>{ACT_STATUS[it.status as ActStatus] ?? it.status}</Badge>}
                  </div>
                  {it.performers.length > 0 && <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{it.performers.join(', ')}</div>}
                  {it.tech && <div className="mt-0.5 text-xs text-slate-500">Technik: {it.tech}</div>}
                </div>
                <div className="tabular shrink-0 pt-0.5 text-xs text-slate-500">{it.durationMin} min</div>
              </li>
            ))}
          </ol>
          <div className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">
            Ende etwa {p.endTime} Uhr · Gesamtdauer {Math.floor(p.totalMin / 60)} h {p.totalMin % 60} min
          </div>
        </Card>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ Proben

function Rsvp({ id }: { id: string }) {
  const v = useMember()
  const toast = useToast((s) => s.show)
  const r = responseOf(v, 'rsvp', id)
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState(r?.value.note ?? '')
  const status = r?.value.status
  const send = async (s: 'ja' | 'nein' | 'vielleicht', n = note) => {
    if (v.preview) return toast('Nur Vorschau – nichts gespeichert')
    const ok = await v.respond('rsvp', id, { status: s, note: n.trim().slice(0, 300) || undefined })
    toast(ok ? 'Rückmeldung gespeichert' : 'Konnte nicht speichern – bist du online?')
  }
  const opts: { s: 'ja' | 'vielleicht' | 'nein'; label: string; on: string }[] = [
    { s: 'ja', label: 'Bin dabei', on: 'bg-emerald-600 text-white border-emerald-600' },
    { s: 'vielleicht', label: 'Vielleicht', on: 'bg-amber-500 text-white border-amber-500' },
    { s: 'nein', label: 'Kann nicht', on: 'bg-rose-600 text-white border-rose-600' },
  ]
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Zu- oder absagen">
        {opts.map((o) => (
          <button
            key={o.s}
            onClick={() => send(o.s)}
            aria-pressed={status === o.s}
            className={cx(
              'h-8 rounded-lg border px-3 text-xs font-medium transition-colors',
              status === o.s ? o.on : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
            )}
          >
            {o.label}
          </button>
        ))}
        <button onClick={() => setNoteOpen((x) => !x)} className="h-8 px-2 text-xs text-slate-500 underline-offset-2 hover:underline">
          {r?.value.note ? 'Notiz ändern' : 'Notiz'}
        </button>
      </div>
      {r?.value.note && !noteOpen && <p className="text-xs text-slate-500">„{r.value.note}“</p>}
      {noteOpen && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setNoteOpen(false)
            void send(status ?? 'vielleicht', note)
          }}
        >
          <TextInput value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="z. B. komme 20 Min später" />
          <Button type="submit" size="md" variant="primary">
            Speichern
          </Button>
        </form>
      )}
    </div>
  )
}

function MProben() {
  const v = useMember()
  const p = sharedOf<ProbenPayload>(v, 'konzert.proben')
  const mein = personalOf<MeinPayload>(v, 'konzert.mein')
  const [showPast, setShowPast] = useState(false)
  if (!p) return <NotShared what="Der Probenplan" />
  const today = todayISO()
  const upcoming = p.rehearsals.filter((r) => r.date >= today)
  const past = p.rehearsals.filter((r) => r.date < today).reverse()
  const meinOf = (id: string) => mein?.rehearsals.find((r) => r.id === id)
  return (
    <div className="space-y-5">
      <PageHeader title="Proben" subtitle="Sag kurz Bescheid, ob du kommst – das hilft bei der Planung." />
      {mein && mein.recorded > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/70 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="text-xs text-slate-500">Deine Anwesenheit</div>
            <div className="tabular mt-1 text-2xl font-bold">{mein.rate == null ? '–' : `${Math.round(mein.rate * 100)} %`}</div>
            <div className="text-xs text-slate-500">bei {mein.recorded} erfassten Proben</div>
          </div>
        </div>
      )}
      {upcoming.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="Keine anstehenden Proben" />
        </Card>
      ) : (
        <div className="space-y-3">
          {upcoming.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">{r.title || 'Probe'}</div>
                  <div className="text-sm text-slate-500">
                    {formatDay(r.date)} ({untilText(r.date)}) · {timeRange(r.start, r.end)}
                    {r.location ? ` · ${r.location}` : ''}
                  </div>
                  {r.acts.length > 0 && <div className="mt-1 text-xs text-slate-500">Geprobt: {r.acts.join(', ')}</div>}
                </div>
                {meinOf(r.id)?.invited && <Badge tone="brand">Du bist eingeplant</Badge>}
              </div>
              <div className="mt-3">
                <Rsvp id={r.id} />
              </div>
            </Card>
          ))}
        </div>
      )}
      {past.length > 0 && (
        <div>
          <button onClick={() => setShowPast((x) => !x)} className="flex items-center gap-1 text-sm font-medium text-slate-500">
            <Icon name={showPast ? 'chevronDown' : 'chevronRight'} className="size-4" />
            Vergangene Proben ({past.length})
          </button>
          {showPast && (
            <Card className="mt-2" bodyClass="p-0">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {past.map((r) => {
                  const a = meinOf(r.id)?.attendance
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 truncate">
                        {formatDay(r.date)} · {r.title || 'Probe'}
                      </span>
                      {a ? <Badge tone={a === 'present' ? 'green' : a === 'late' ? 'amber' : a === 'excused' ? 'blue' : 'red'}>{ATTENDANCE[a].label}</Badge> : <span className="text-xs text-slate-400">–</span>}
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ Aufgaben

function TaskRow({ t, done, onToggle, showAssignee }: { t: SharedTask; done: boolean; onToggle?: (done: boolean) => void; showAssignee?: boolean }) {
  const overdue = !done && t.due && t.due < todayISO()
  return (
    <li className="flex items-start gap-3 rounded-lg px-1 py-1.5">
      {onToggle ? (
        <button
          onClick={() => onToggle(!done)}
          aria-label={done ? 'Als offen markieren' : 'Als erledigt markieren'}
          className={cx(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors',
            done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600',
          )}
        >
          {done && <Icon name="check" className="size-3.5" />}
        </button>
      ) : (
        <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', done ? 'bg-emerald-500' : t.status === 'doing' ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-600')} />
      )}
      <div className="min-w-0 flex-1">
        <div className={cx('text-sm', done && 'text-slate-400 line-through')}>{t.title}</div>
        <div className="flex flex-wrap gap-x-2 text-xs text-slate-500">
          {t.due && <span className={cx(overdue && 'font-medium text-rose-600')}>bis {formatDay(t.due)}</span>}
          {t.category && <span>{t.category}</span>}
          {showAssignee && <span>{t.assignee ?? 'noch niemand'}</span>}
          {t.priority === 1 && <span className="font-medium text-rose-600">wichtig</span>}
          {t.subtasks.length > 0 && (
            <span>
              {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length} Schritte
            </span>
          )}
        </div>
      </div>
    </li>
  )
}

function MAufgaben() {
  const v = useMember()
  const toast = useToast((s) => s.show)
  const mine = personalOf<MeineAufgabenPayload>(v, 'konzert.aufgaben')
  const at = v.personal['konzert.aufgaben']?.updatedAt
  const tasks = mine?.tasks ?? []
  const open = tasks.filter((t) => !taskDone(v, t, at))
  const done = tasks.filter((t) => taskDone(v, t, at))
  const toggle = async (t: SharedTask, d: boolean) => {
    if (v.preview) return toast('Nur Vorschau – nichts gespeichert')
    const ok = await v.respond('task', t.id, { done: d })
    toast(ok ? (d ? 'Erledigt – danke!' : 'Wieder offen') : 'Konnte nicht speichern – bist du online?')
  }
  return (
    <div className="space-y-5">
      <PageHeader title="Meine Aufgaben" subtitle="Hak ab, was erledigt ist – die Orga sieht es sofort." />
      {!mine || tasks.length === 0 ? (
        <Card>
          <EmptyState icon="checkSquare" title="Dir sind keine Aufgaben zugewiesen" />
        </Card>
      ) : (
        <>
          <Card title={`Offen (${open.length})`}>
            {open.length ? (
              <ul>
                {open.map((t) => (
                  <TaskRow key={t.id} t={t} done={false} onToggle={(d) => toggle(t, d)} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Alles erledigt.</p>
            )}
          </Card>
          {done.length > 0 && (
            <Card title={`Erledigt (${done.length})`}>
              <ul>
                {done.map((t) => (
                  <TaskRow key={t.id} t={t} done onToggle={(d) => toggle(t, d)} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function MTeam() {
  const v = useMember()
  const p = sharedOf<TeamPayload>(v, 'konzert.team')
  const [filter, setFilter] = useState<'offen' | 'alle'>('offen')
  if (!p) return <NotShared what="Das Aufgaben-Board" />
  const list = p.tasks.filter((t) => filter === 'alle' || t.status !== 'done')
  const groups: { id: SharedTask['status']; label: string }[] = [
    { id: 'doing', label: 'In Arbeit' },
    { id: 'todo', label: 'Offen' },
    { id: 'done', label: 'Erledigt' },
  ]
  return (
    <div className="space-y-5">
      <PageHeader
        title="Alle Aufgaben"
        subtitle="Wer kümmert sich um was – nur zum Lesen."
        actions={
          <div className="inline-flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['offen', 'alle'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cx('rounded-lg px-3 py-1 text-sm font-medium', filter === f ? 'bg-white shadow-sm dark:bg-slate-950' : 'text-slate-600 dark:text-slate-400')}
              >
                {f === 'offen' ? 'Offen' : 'Alle'}
              </button>
            ))}
          </div>
        }
      />
      {list.length === 0 && (
        <Card>
          <EmptyState icon="checkSquare" title="Keine offenen Aufgaben" />
        </Card>
      )}
      {groups.map((g) => {
        const items = list.filter((t) => t.status === g.id)
        if (!items.length) return null
        return (
          <Card key={g.id} title={`${g.label} (${items.length})`}>
            <ul>
              {items.map((t) => (
                <TaskRow key={t.id} t={t} done={t.status === 'done'} showAssignee />
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------ Material

function MMaterial() {
  const v = useMember()
  const p = sharedOf<MaterialPayload>(v, 'konzert.material')
  const groups = useMemo(() => {
    const m = new Map<string, MaterialPayload['items']>()
    for (const it of p?.items ?? []) m.set(it.category || 'Sonstiges', [...(m.get(it.category || 'Sonstiges') ?? []), it])
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'))
  }, [p])
  if (!p) return <NotShared what="Die Materialliste" />
  const missing = p.items.filter((i) => i.status === 'fehlt').length
  return (
    <div className="space-y-5">
      <PageHeader title="Material" subtitle={`${p.items.length} Posten · ${missing} fehlen noch`} />
      {p.items.length === 0 && (
        <Card>
          <EmptyState icon="package" title="Noch keine Materialliste" />
        </Card>
      )}
      {groups.map(([cat, items]) => (
        <Card key={cat} title={cat} bodyClass="p-0">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((it) => (
              <li key={it.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {it.qty > 1 && <span className="tabular text-slate-500">{it.qty}× </span>}
                    {it.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {[it.assignee && `kümmert sich: ${it.assignee}`, it.source && `von: ${it.source}`, it.source && (it.returned ? 'zurückgegeben' : 'noch zurückgeben')].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <Badge tone={it.status === 'da' ? 'green' : it.status === 'organisiert' ? 'blue' : 'red'}>{it.status === 'da' ? 'Da' : it.status === 'organisiert' ? 'Organisiert' : 'Fehlt'}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ Konto

function MKonto() {
  const v = useMember()
  const username = useAuth((s) => s.me?.username ?? '')
  const toast = useToast((s) => s.show)
  const [name, setName] = useState(v.name)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const saveName = async () => {
    if (v.preview) return toast('Nur Vorschau')
    const n = name.trim()
    if (!n) return
    setBusy(true)
    const { error } = await supabase.rpc('kompass_set_name', { new_name: n })
    setBusy(false)
    if (error) return toast('Konnte nicht speichern')
    await refreshMe()
    toast('Name gespeichert')
  }
  const savePw = async () => {
    if (v.preview) return toast('Nur Vorschau')
    if (pw.length < 8) return toast('Mindestens 8 Zeichen')
    if (pw !== pw2) return toast('Die Passwörter stimmen nicht überein')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return toast(/different|same/i.test(error.message) ? 'Das ist schon dein Passwort' : 'Passwort konnte nicht geändert werden')
    setPw('')
    setPw2('')
    toast('Passwort geändert')
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Dein Konto"
        subtitle={[!v.preview && username ? `Benutzername: ${username}` : '', v.role ? `Rolle: ${v.role}` : ''].filter(Boolean).join(' · ') || undefined}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Name" icon="user">
          <div className="flex gap-2">
            <TextInput value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Dein Name" />
            <Button onClick={saveName} disabled={busy || !name.trim() || name.trim() === v.name}>
              Speichern
            </Button>
          </div>
        </Card>
        <Card title="Das siehst du" icon="eye">
          {v.permissions.length ? (
            <ul className="space-y-1.5 text-sm">
              {PERMISSIONS.filter((p) => v.permissions.includes(p.id)).map((p) => (
                <li key={p.id} className="flex gap-2">
                  <Icon name={PERMISSION_BY_ID[p.id].icon} className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  <span>
                    <span className="font-medium">{p.label}</span>
                    <span className="block text-xs text-slate-500">{p.desc}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Noch nichts freigegeben.</p>
          )}
        </Card>
        <Card title="Passwort ändern" icon="shield">
          <div className="space-y-2">
            <Field label="Neues Passwort">
              <TextInput type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </Field>
            <Field label="Wiederholen">
              <TextInput type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </Field>
            <Button onClick={savePw} disabled={busy || !pw}>
              Passwort ändern
            </Button>
          </div>
        </Card>
        <Card title="Abmelden" icon="upload">
          <p className="mb-3 text-sm text-slate-500">Auf geteilten Geräten bitte immer abmelden.</p>
          <Button variant="secondary" onClick={() => (v.preview ? toast('Nur Vorschau') : void signOut())}>
            Abmelden
          </Button>
        </Card>
      </div>
    </div>
  )
}
