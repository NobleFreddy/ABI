import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Icon, type IconName } from './Icon'
import { AreaDot, Toaster } from './kit'
import { CommandPalette, usePalette } from './CommandPalette'
import { useKonzert } from '../store/konzert'
import type { AreaId } from '../lib/areas'
import { cx } from './ui'
import { useStore } from '../store/store'
import { useBackup, daysSinceBackup, downloadBackup, reconnectBackupFile } from '../lib/backup'
import { daysBetween, formatClock, todayISO } from '../lib/dates'
import { TimerController, useTimerDisplay } from './TimerController'
import { SUBJECT_BY_ID } from '../content/subjects'
import { AccountMini, CloudConflictDialog, LogoutDialog } from './Konto'
import { useCloud } from '../lib/cloud'

interface NavItem {
  to: string
  label: string
  icon: IconName
}
interface NavGroup {
  id: string
  label: string
  area?: AreaId
  icon: IconName
  items: NavItem[]
}

const TOP: NavItem[] = [
  { to: '/', label: 'Heute', icon: 'sun' },
  { to: '/kalender', label: 'Kalender', icon: 'calendar' },
  { to: '/aufgaben', label: 'Aufgaben', icon: 'checkSquare' },
]

const GROUPS: NavGroup[] = [
  {
    id: 'abi',
    label: 'Abi',
    area: 'abi',
    icon: 'grades',
    items: [
      { to: '/abi', label: 'Übersicht', icon: 'home' },
      { to: '/noten', label: 'Noten & Kurse', icon: 'grades' },
      { to: '/rechner', label: 'Abi-Rechner', icon: 'calculator' },
      { to: '/simulation', label: 'Simulation', icon: 'sparkles' },
      { to: '/lernplan', label: 'Lernplan', icon: 'map' },
      { to: '/karteikarten', label: 'Karteikarten', icon: 'cards' },
      { to: '/quiz', label: 'Quiz', icon: 'quiz' },
      { to: '/timer', label: 'Lern-Timer', icon: 'timer' },
    ],
  },
  {
    id: 'konzert',
    label: 'Abikonzert',
    area: 'konzert',
    icon: 'music',
    items: [
      { to: '/konzert', label: 'Übersicht', icon: 'home' },
      { to: '/konzert/programm', label: 'Programm', icon: 'list' },
      { to: '/konzert/proben', label: 'Proben', icon: 'mic' },
      { to: '/konzert/aufgaben', label: 'Aufgaben', icon: 'checkSquare' },
      { to: '/konzert/kasse', label: 'Kasse & Tickets', icon: 'wallet' },
      { to: '/konzert/material', label: 'Material', icon: 'package' },
      { to: '/konzert/live', label: 'Live-Modus', icon: 'play' },
    ],
  },
  {
    id: 'stufe',
    label: 'Stufe',
    area: 'stufe',
    icon: 'users',
    items: [{ to: '/stufe', label: 'Stufenliste', icon: 'users' }],
  },
  {
    id: 'schule',
    label: 'Schule',
    area: 'schule',
    icon: 'book',
    items: [
      { to: '/schule', label: 'Übersicht', icon: 'home' },
      { to: '/schule/stundenplan', label: 'Stundenplan', icon: 'clock' },
      { to: '/schule/hausaufgaben', label: 'Hausaufgaben', icon: 'checkSquare' },
      { to: '/schule/klausuren', label: 'Klausuren', icon: 'calendar' },
      { to: '/schule/fehlzeiten', label: 'Fehlzeiten', icon: 'alert' },
    ],
  },
  {
    id: 'leben',
    label: 'Ich',
    area: 'privat',
    icon: 'user',
    items: [
      { to: '/gewohnheiten', label: 'Gewohnheiten', icon: 'flame' },
      { to: '/journal', label: 'Journal', icon: 'book' },
      { to: '/notizen', label: 'Notizen & Ideen', icon: 'inbox' },
    ],
  },
]

const OPEN_KEY = 'kompass-nav-open'
function loadOpen(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function useApplyTheme() {
  const theme = useStore((s) => s.settings.theme)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function Countdown() {
  const dates = useStore((s) => s.settings.examDates)
  const konzert = useKonzert((s) => s.info)
  const today = todayISO()
  const list = [
    ...Object.entries(dates).map(([id, d]) => ({ label: `Abi ${SUBJECT_BY_ID[id as keyof typeof SUBJECT_BY_ID]?.name ?? ''}`, d, area: 'abi' as AreaId })),
    ...(konzert.date ? [{ label: konzert.title || 'Abikonzert', d: konzert.date, area: 'konzert' as AreaId }] : []),
  ]
    .map((x) => ({ ...x, days: daysBetween(today, x.d) }))
    .filter((x) => x.days >= 0)
    .sort((a, b) => a.days - b.days)
  const next = list[0]
  if (!next) return null
  return (
    <div className="rounded-xl border border-slate-200/70 px-3 py-2.5 dark:border-slate-800">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <AreaDot area={next.area} className="size-1.5" /> Als Nächstes
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">{next.label}</span>
        <span className="tabular shrink-0 text-sm font-semibold">{next.days === 0 ? 'heute' : `${next.days} T.`}</span>
      </div>
    </div>
  )
}

function TimerPill() {
  const { running, label, remainingSec } = useTimerDisplay()
  if (!running) return null
  return (
    <NavLink
      to="/timer"
      className="tabular flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
    >
      <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
      {label} · {formatClock(remainingSec)}
    </NavLink>
  )
}

function NavRow({ it, onNavigate, inset }: { it: NavItem; onNavigate?: () => void; inset?: boolean }) {
  return (
    <NavLink
      to={it.to}
      end={it.to === '/' || it.to === '/konzert' || it.to === '/abi' || it.to === '/schule'}
      onClick={onNavigate}
      className={({ isActive }) =>
        cx(
          'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors',
          inset && 'pl-8',
          isActive
            ? 'bg-slate-900/[0.06] text-slate-900 dark:bg-white/10 dark:text-white'
            : 'text-slate-500 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
        )
      }
    >
      {!inset && <Icon name={it.icon} className="size-4" />}
      {it.label}
    </NavLink>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const loc = useLocation()
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(loadOpen)
  const setPalette = usePalette((s) => s.setOpen)
  const isIn = (g: NavGroup) => g.items.some((i) => (i.to === '/' ? loc.pathname === '/' : loc.pathname === i.to || loc.pathname.startsWith(i.to + '/')))
  const toggle = (id: string, current: boolean) => {
    const next = { ...openMap, [id]: !current }
    setOpenMap(next)
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next))
    } catch {
      /* egal */
    }
  }
  return (
    <nav className="flex h-full flex-col gap-4 overflow-y-auto px-3 py-4">
      <div className="flex items-center gap-2.5 px-2">
        <div className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
          <Icon name="compass" className="size-[18px]" />
        </div>
        <div className="leading-tight">
          <div className="font-semibold tracking-tight">Kompass</div>
          <div className="text-[11px] text-slate-500">Plan & Leben</div>
        </div>
      </div>
      <button
        onClick={() => {
          setPalette(true)
          onNavigate?.()
        }}
        className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-left text-[13px] text-slate-400 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
      >
        <Icon name="search" className="size-4" />
        <span className="flex-1">Suchen oder anlegen</span>
        <kbd className="rounded border border-slate-200 px-1 text-[10px] dark:border-slate-700">Strg K</kbd>
      </button>
      <Countdown />
      <TimerPill />
      <ul className="space-y-0.5">
        {TOP.map((it) => (
          <li key={it.to}>
            <NavRow it={it} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
      <div className="space-y-1">
        <div className="px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">Bereiche</div>
        {GROUPS.map((g) => {
          const active = isIn(g)
          const open = openMap[g.id] ?? active
          return (
            <div key={g.id}>
              <button
                onClick={() => toggle(g.id, open)}
                className={cx(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                  active ? 'text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                <span className="flex size-4 items-center justify-center">
                  {g.area ? <AreaDot area={g.area} className="size-2.5" /> : <Icon name={g.icon} className="size-4" />}
                </span>
                <span className="flex-1 text-left">{g.label}</span>
                <Icon name={open ? 'chevronDown' : 'chevronRight'} className="size-3.5 opacity-50" />
              </button>
              {open && (
                <ul className="mt-0.5 space-y-0.5">
                  {g.items.map((it) => (
                    <li key={it.to}>
                      <NavRow it={it} onNavigate={onNavigate} inset />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-auto space-y-2">
        <NavRow it={{ to: '/mitglieder', label: 'Mitglieder & Freigaben', icon: 'users' }} onNavigate={onNavigate} />
        <NavRow it={{ to: '/einstellungen', label: 'Einstellungen & Backup', icon: 'settings' }} onNavigate={onNavigate} />
        <AccountMini />
        <BackupMini />
      </div>
    </nav>
  )
}

function BackupMini() {
  const status = useBackup((s) => s.status)
  const last = useStore((s) => s.meta.lastBackupAt)
  const days = daysSinceBackup(last)
  const ok = status === 'active'
  return (
    <NavLink
      to="/einstellungen"
      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-500 hover:bg-slate-900/[0.04] dark:hover:bg-white/5"
    >
      <Icon name="shield" className={cx('size-4', ok ? 'text-emerald-500' : 'text-amber-500')} />
      <span>
        Gespeichert ✓
        <br />
        {ok ? 'Auto-Backup aktiv' : days == null ? 'Noch kein Backup' : `Backup vor ${days} Tag${days === 1 ? '' : 'en'}`}
      </span>
    </NavLink>
  )
}

function BackupBanner() {
  const status = useBackup((s) => s.status)
  const last = useStore((s) => s.meta.lastBackupAt)
  const created = useStore((s) => s.meta.createdAt)
  const [hidden, setHidden] = useState(false)
  const cloudReady = useCloud((s) => s.ready)
  const days = daysSinceBackup(last)
  const ageDays = Math.floor((Date.now() - new Date(created).getTime()) / 86400000)

  if (hidden) return null
  if (status === 'needs-permission') {
    return (
      <Banner onClose={() => setHidden(true)}>
        Das Auto-Backup braucht nach dem Neustart deine Erlaubnis.
        <button className="ml-2 font-semibold underline" onClick={() => reconnectBackupFile()}>
          Backup wieder verbinden
        </button>
      </Banner>
    )
  }
  if (status === 'active' || cloudReady) return null
  if ((days == null && ageDays >= 2) || (days != null && days > 7)) {
    return (
      <Banner onClose={() => setHidden(true)}>
        {days == null ? 'Du hast noch kein Backup gemacht.' : `Dein letztes Backup ist ${days} Tage her.`}
        <button className="ml-2 font-semibold underline" onClick={() => downloadBackup()}>
          Jetzt sichern
        </button>
        <NavLink to="/einstellungen" className="ml-2 underline">
          Auto-Backup einrichten
        </NavLink>
      </Banner>
    )
  }
  return null
}

function Banner({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200">
      <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onClose} aria-label="Hinweis schließen" className="opacity-60 hover:opacity-100">
        <Icon name="x" className="size-4" />
      </button>
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  useApplyTheme()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    setOpen(false)
    window.scrollTo(0, 0)
  }, [loc.pathname])

  return (
    <div className="min-h-dvh lg:flex">
      <TimerController />
      <CommandPalette />
      <Toaster />
      <CloudConflictDialog />
      <LogoutDialog />
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-slate-200/70 bg-[#fbfbfc] lg:block dark:border-slate-800/80 dark:bg-[#0e1118]">
        <Sidebar />
      </aside>

      {/* Mobile Kopfzeile */}
      <div className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200/70 bg-white/90 px-4 py-2.5 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
        <button
          onClick={() => setOpen(true)}
          className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Menü öffnen"
        >
          <Icon name="menu" />
        </button>
        <div className="font-semibold tracking-tight">Kompass</div>
        <div className="ml-auto flex items-center gap-2">
          <TimerPill />
          <button
            onClick={() => usePalette.getState().setOpen(true)}
            className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Suchen oder anlegen"
          >
            <Icon name="search" />
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-950/50" />
          <aside
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <BackupBanner />
        {children}
      </main>
    </div>
  )
}
