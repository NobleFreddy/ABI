/**
 * Bausteine für Gewohnheiten, Check-in und Rückblick.
 * Diagramme nach den Dataviz-Regeln: Farbe aus der validierten Palette (Gewohnheit = Kategorie,
 * Stimmung = divergierend rot ↔ grau ↔ blau), Hover-Tooltip pro Zelle/Balken, Legende mit Text.
 */
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useLeben, type DayCheck, type Habit } from '../store/leben'
import { isDone, isScheduled } from '../lib/habits'
import { addDays, formatDay, parseISO, todayISO } from '../lib/dates'
import { cx } from './ui'
import { Icon } from './Icon'

export const MOODS = [
  { v: 1, emoji: '😞', label: 'mies' },
  { v: 2, emoji: '😕', label: 'nicht so' },
  { v: 3, emoji: '😐', label: 'okay' },
  { v: 4, emoji: '🙂', label: 'gut' },
  { v: 5, emoji: '😄', label: 'super' },
]
export const ENERGY = ['sehr müde', 'müde', 'normal', 'fit', 'voller Energie']
export const moodColor = (v: number) => `var(--mood-${v})`

// ------------------------------------------------------------------ Tooltip

interface Tip {
  x: number
  y: number
  content: ReactNode
}

/** Hover-Tooltip, relativ zu einem Container positioniert. */
export function useTip() {
  const ref = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const show = (e: React.MouseEvent | React.FocusEvent, content: ReactNode) => {
    const box = ref.current?.getBoundingClientRect()
    const r = (e.currentTarget as Element).getBoundingClientRect()
    if (!box) return
    setTip({ x: r.left + r.width / 2 - box.left, y: r.top - box.top, content })
  }
  const layer = tip ? (
    <div
      className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-snug whitespace-nowrap text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
      style={{ left: tip.x, top: tip.y - 6 }}
    >
      {tip.content}
    </div>
  ) : null
  return { ref, show, hide: () => setTip(null), layer }
}

// ------------------------------------------------------------------ Gewohnheit abhaken

export function HabitToggle({ habit, date, size = 'md' }: { habit: Habit; date: string; size?: 'md' | 'sm' }) {
  const value = useLeben((s) => s.habitLog[date]?.[habit.id] ?? 0)
  const setValue = useLeben((s) => s.setHabitValue)
  const done = value >= habit.target
  const dim = size === 'sm' ? 'size-7' : 'size-9'
  if (habit.target <= 1)
    return (
      <button
        onClick={() => setValue(date, habit.id, done ? 0 : 1)}
        aria-label={done ? `${habit.name}: erledigt – zurücknehmen` : `${habit.name} abhaken`}
        aria-pressed={done}
        className={cx(dim, 'flex shrink-0 items-center justify-center rounded-full border-2 transition', done ? 'border-transparent text-white' : 'border-slate-300 hover:border-slate-400 dark:border-slate-600')}
        style={done ? { background: habit.color } : undefined}
      >
        {done && <Icon name="check" className="size-4" strokeWidth={3} />}
      </button>
    )
  const step = habit.target >= 10 ? 5 : 1
  if (size === 'sm')
    return (
      <button
        onClick={() => setValue(date, habit.id, done ? 0 : Math.min(habit.target, value + step))}
        aria-label={done ? `${habit.name}: geschafft – zurücksetzen` : `${habit.name}: +${step} ${habit.unit}`}
        title={done ? 'Geschafft – klicken zum Zurücksetzen' : `+${step} ${habit.unit}`}
        className="tabular relative flex h-7 min-w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-300 px-2 text-[11px] font-medium dark:border-slate-600"
      >
        <span className="absolute inset-y-0 left-0" style={{ width: `${Math.min(100, (value / habit.target) * 100)}%`, background: done ? habit.color : `color-mix(in srgb, ${habit.color} 35%, transparent)` }} />
        <span className={cx('relative', done && 'text-white')}>
          {done ? <Icon name="check" className="size-4" strokeWidth={3} /> : `${value}/${habit.target}`}
        </span>
      </button>
    )
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button onClick={() => setValue(date, habit.id, Math.max(0, value - step))} className="flex size-7 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800" aria-label="weniger">
        <Icon name="minus" className="size-3.5" />
      </button>
      <span className="tabular w-16 text-center text-xs">
        <span className={cx('font-semibold', done && 'text-slate-900 dark:text-white')}>{value}</span>
        <span className="text-slate-400">
          /{habit.target} {habit.unit}
        </span>
      </span>
      <button
        onClick={() => setValue(date, habit.id, value + step)}
        className={cx('flex size-7 items-center justify-center rounded-full text-white', !done && 'opacity-90')}
        style={{ background: habit.color }}
        aria-label="mehr"
      >
        <Icon name="plus" className="size-3.5" />
      </button>
    </div>
  )
}

/** Letzte 7 Tage als Punkte: voll = geschafft, teilweise = anteilig, Ring = geplant aber offen. */
export function WeekStrip({ habit, today = todayISO() }: { habit: Habit; today?: string }) {
  const log = useLeben((s) => s.habitLog)
  const tip = useTip()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  return (
    <div ref={tip.ref} className="relative flex items-center gap-1" onMouseLeave={tip.hide}>
      {days.map((d) => {
        const v = log[d]?.[habit.id] ?? 0
        const done = isDone(habit, log, d)
        const planned = isScheduled(habit, d) && d >= habit.createdAt
        const share = Math.min(1, v / habit.target)
        return (
          <span
            key={d}
            onMouseEnter={(e) => tip.show(e, `${formatDay(d)}: ${done ? 'geschafft' : v ? `${v}/${habit.target} ${habit.unit}` : planned ? 'offen' : 'nicht geplant'}`)}
            className={cx('flex size-4 items-center justify-center rounded-full', d === today && 'ring-1 ring-slate-400 ring-offset-1 dark:ring-offset-slate-900')}
            style={{
              background: done ? habit.color : v ? `color-mix(in srgb, ${habit.color} ${Math.round(share * 70) + 15}%, var(--chart-empty))` : planned ? 'var(--chart-empty)' : 'transparent',
              border: !done && !v && !planned ? '1px dashed var(--chart-grid)' : undefined,
            }}
          />
        )
      })}
      {tip.layer}
    </div>
  )
}

// ------------------------------------------------------------------ Check-in

export function CheckIn({ date = todayISO(), compact }: { date?: string; compact?: boolean }) {
  const day = useLeben((s) => s.days[date]) as DayCheck | undefined
  const setDay = useLeben((s) => s.setDay)
  const sleep = day?.sleep
  return (
    <div className={cx('grid gap-3', compact ? 'grid-cols-1' : 'sm:grid-cols-3')}>
      <div>
        <div className="mb-1 text-xs font-medium text-slate-500">Stimmung</div>
        <div className="flex gap-1">
          {MOODS.map((m) => (
            <button
              key={m.v}
              onClick={() => setDay(date, { mood: day?.mood === m.v ? undefined : m.v })}
              title={m.label}
              aria-label={`Stimmung: ${m.label}`}
              aria-pressed={day?.mood === m.v}
              className={cx(
                'flex size-9 items-center justify-center rounded-xl text-lg transition',
                day?.mood === m.v ? 'scale-110 ring-2 ring-offset-1 dark:ring-offset-slate-900' : 'opacity-60 grayscale hover:opacity-100 hover:grayscale-0',
              )}
              style={day?.mood === m.v ? { background: `color-mix(in srgb, ${moodColor(m.v)} 30%, transparent)`, ['--tw-ring-color' as string]: moodColor(m.v) } : undefined}
            >
              {m.emoji}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-xs font-medium text-slate-500">Energie{day?.energy ? `: ${ENERGY[day.energy - 1]}` : ''}</div>
        <div className="flex h-9 items-center gap-1">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              onClick={() => setDay(date, { energy: day?.energy === v ? undefined : v })}
              aria-label={`Energie ${v} von 5: ${ENERGY[v - 1]}`}
              className={cx('h-6 w-5 rounded-md transition', (day?.energy ?? 0) >= v ? 'bg-amber-400' : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-700')}
              style={{ height: `${12 + v * 4}px` }}
            />
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-xs font-medium text-slate-500">Schlaf letzte Nacht</div>
        <div className="flex h-9 items-center gap-1.5">
          <button onClick={() => setDay(date, { sleep: Math.max(0, (sleep ?? 7.5) - 0.5) })} className="flex size-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800" aria-label="weniger Schlaf">
            <Icon name="minus" className="size-3.5" />
          </button>
          <button onClick={() => sleep == null && setDay(date, { sleep: 7.5 })} className="tabular w-14 text-center text-sm font-semibold">
            {sleep != null ? `${sleep.toLocaleString('de-DE')} h` : <span className="text-xs font-normal text-slate-400">– h</span>}
          </button>
          <button onClick={() => setDay(date, { sleep: Math.min(14, (sleep ?? 7) + 0.5) })} className="flex size-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800" aria-label="mehr Schlaf">
            <Icon name="plus" className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Diagramme

const CELL = 13
const GAP = 3

/** Wochen × Wochentage, Montag oben; endet mit der Woche von `end`. */
function gridDates(end: string, weeks: number) {
  const e = parseISO(end)
  const dayIdx = (e.getDay() + 6) % 7
  const start = addDays(end, -dayIdx - (weeks - 1) * 7)
  const out: { date: string; col: number; row: number }[] = []
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) out.push({ date: addDays(start, w * 7 + d), col: w, row: d })
  return out
}

/** Gewohnheit über viele Wochen: Farbe der Gewohnheit = geschafft, anteilig = heller, leer = offen. */
export function HabitHeatmap({ habit, weeks = 26, end = todayISO() }: { habit: Habit; weeks?: number; end?: string }) {
  const log = useLeben((s) => s.habitLog)
  const tip = useTip()
  const cells = useMemo(() => gridDates(end, weeks), [end, weeks])
  const W = weeks * (CELL + GAP) + 22
  const H = 7 * (CELL + GAP)
  return (
    <div ref={tip.ref} className="relative" onMouseLeave={tip.hide}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-2xl" role="img" aria-label={`${habit.name}: Verlauf der letzten ${weeks} Wochen`}>
        {['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((l, i) => (
          <text key={i} x={0} y={i * (CELL + GAP) + CELL - 3} className="fill-slate-400 text-[8px]">
            {l}
          </text>
        ))}
        {cells.map((c) => {
          // vor dem Start der Gewohnheit nichts zeichnen (außer es wurde nachgetragen)
          if (c.date > end || (c.date < habit.createdAt && !log[c.date]?.[habit.id])) return null
          const v = log[c.date]?.[habit.id] ?? 0
          const done = v >= habit.target
          const planned = isScheduled(habit, c.date) && c.date >= habit.createdAt
          const share = Math.min(1, v / habit.target)
          const fill = done ? habit.color : v ? `color-mix(in srgb, ${habit.color} ${Math.round(share * 60) + 15}%, var(--chart-empty))` : planned ? 'var(--chart-empty)' : 'transparent'
          const label = `${formatDay(c.date)}: ${done ? 'geschafft' : v ? `${v}/${habit.target} ${habit.unit}` : planned ? 'offen' : 'nicht geplant'}`
          return (
            <g key={c.date} onMouseEnter={(e) => tip.show(e, label)}>
              {/* größere, unsichtbare Trefferfläche */}
              <rect x={22 + c.col * (CELL + GAP) - 1.5} y={c.row * (CELL + GAP) - 1.5} width={CELL + GAP} height={CELL + GAP} fill="transparent" />
              <rect
                x={22 + c.col * (CELL + GAP)}
                y={c.row * (CELL + GAP)}
                width={CELL}
                height={CELL}
                rx={3}
                fill={fill}
                stroke={!planned && !v ? 'var(--chart-grid)' : 'none'}
                strokeDasharray={!planned && !v ? '2 2' : undefined}
              >
                <title>{label}</title>
              </rect>
            </g>
          )
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1">
          <span className="size-3 rounded-[3px]" style={{ background: habit.color }} /> geschafft
        </span>
        {habit.target > 1 && (
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-[3px]" style={{ background: `color-mix(in srgb, ${habit.color} 45%, var(--chart-empty))` }} /> teilweise
          </span>
        )}
        <span className="flex items-center gap-1">
          <span className="size-3 rounded-[3px]" style={{ background: 'var(--chart-empty)' }} /> offen
        </span>
        <span className="flex items-center gap-1">
          <span className="size-3 rounded-[3px] border border-dashed" style={{ borderColor: 'var(--chart-grid)' }} /> nicht geplant
        </span>
      </div>
      {tip.layer}
    </div>
  )
}

/** Stimmungskalender: jede Zelle ein Tag, divergierende Farbe von „mies“ bis „super“. */
export function MoodCalendar({ weeks = 12, end = todayISO() }: { weeks?: number; end?: string }) {
  const days = useLeben((s) => s.days)
  const tip = useTip()
  const cells = useMemo(() => gridDates(end, weeks), [end, weeks])
  const W = weeks * (CELL + GAP) + 22
  const H = 7 * (CELL + GAP)
  return (
    <div ref={tip.ref} className="relative" onMouseLeave={tip.hide}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-md" role="img" aria-label={`Stimmung der letzten ${weeks} Wochen`}>
        {['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((l, i) => (
          <text key={i} x={0} y={i * (CELL + GAP) + CELL - 3} className="fill-slate-400 text-[8px]">
            {l}
          </text>
        ))}
        {cells.map((c) => {
          if (c.date > end) return null
          const d = days[c.date]
          const m = d?.mood
          const label = m
            ? `${formatDay(c.date)}: ${MOODS[m - 1].emoji} ${MOODS[m - 1].label}${d?.sleep != null ? ` · ${d.sleep.toLocaleString('de-DE')} h Schlaf` : ''}${d?.energy ? ` · Energie ${d.energy}/5` : ''}`
            : `${formatDay(c.date)}: nichts eingetragen`
          return (
            <g key={c.date} onMouseEnter={(e) => tip.show(e, label)}>
              <rect x={22 + c.col * (CELL + GAP) - 1.5} y={c.row * (CELL + GAP) - 1.5} width={CELL + GAP} height={CELL + GAP} fill="transparent" />
              <rect
                x={22 + c.col * (CELL + GAP)}
                y={c.row * (CELL + GAP)}
                width={CELL}
                height={CELL}
                rx={3}
                fill={m ? moodColor(m) : 'transparent'}
                stroke={m ? 'none' : 'var(--chart-grid)'}
                strokeDasharray={m ? undefined : '2 2'}
              >
                <title>{label}</title>
              </rect>
            </g>
          )
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        {MOODS.map((m) => (
          <span key={m.v} className="flex items-center gap-1">
            <span className="size-3 rounded-[3px]" style={{ background: moodColor(m.v) }} />
            {m.label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="size-3 rounded-[3px] border border-dashed" style={{ borderColor: 'var(--chart-grid)' }} />
          leer
        </span>
      </div>
      {tip.layer}
    </div>
  )
}

/** Schlaf der letzten Tage als Balken (eine Reihe, eine Achse), Richtlinie bei 8 h. */
export function SleepBars({ days: n = 14, end = todayISO() }: { days?: number; end?: string }) {
  const days = useLeben((s) => s.days)
  const tip = useTip()
  const dates = Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
  const max = 10
  const H = 120
  const top = 8
  const bottom = 18
  const left = 22
  const slot = 22
  const bw = slot - 2
  const W = left + n * slot
  const y = (h: number) => top + (H - top - bottom) * (1 - Math.min(h, max) / max)
  const logged = dates.filter((d) => days[d]?.sleep != null)
  const avg = logged.length ? logged.reduce((s, d) => s + days[d].sleep!, 0) / logged.length : null
  return (
    <div ref={tip.ref} className="relative" onMouseLeave={tip.hide}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-md" role="img" aria-label="Schlaf der letzten Tage in Stunden">
        {[0, 4, 8].map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeWidth={t === 0 ? 1 : 0.75} strokeDasharray={t === 8 ? '3 3' : undefined} />
            <text x={left - 4} y={y(t) + 3} textAnchor="end" className="fill-slate-400 text-[8px]">
              {t} h
            </text>
          </g>
        ))}
        {dates.map((d, i) => {
          const h = days[d]?.sleep
          const x = left + i * slot + 1
          const label = `${formatDay(d)}: ${h != null ? `${h.toLocaleString('de-DE')} h Schlaf` : 'nicht eingetragen'}`
          return (
            <g key={d} onMouseEnter={(e) => tip.show(e, label)}>
              <rect x={x - 1} y={top} width={slot} height={H - top - bottom} fill="transparent" />
              {h != null && h > 0 && <path d={barPath(x, y(h), bw, y(0) - y(h))} fill="var(--cat-1)" />}
              {(i % 2 === n % 2 || n <= 8) && (
                <text x={x + bw / 2} y={H - 5} textAnchor="middle" className="fill-slate-400 text-[8px]">
                  {parseISO(d).getDate()}.
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <div className="mt-1 text-[11px] text-slate-500">
        {avg != null ? `Schnitt ${avg.toLocaleString('de-DE', { maximumFractionDigits: 1 })} h an ${logged.length} Tagen · gestrichelt: 8 h` : 'Noch kein Schlaf eingetragen.'}
      </div>
      {tip.layer}
    </div>
  )
}

/** Balken mit 4px gerundeter Oberkante, unten bündig an der Grundlinie. */
function barPath(x: number, yTop: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2)
  return `M${x},${yTop + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + w - r} Q${x + w},${yTop} ${x + w},${yTop + r} V${yTop + h} Z`
}
