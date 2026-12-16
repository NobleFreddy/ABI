/** Bausteine für die Bereiche: Bereichs-Punkt, Filter, Toast, Personenauswahl. */
import { useMemo, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { Link } from 'react-router'
import { AREAS, AREA_BY_ID, type AreaId } from '../lib/areas'
import { useStufe, type Person } from '../store/stufe'
import { Icon } from './Icon'
import { cx } from './ui'

export function AreaDot({ area, className = 'size-2' }: { area: AreaId; className?: string }) {
  return <span className={cx('inline-block shrink-0 rounded-full', className)} style={{ background: AREA_BY_ID[area]?.color }} />
}

export function AreaBadge({ area }: { area: AreaId }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <AreaDot area={area} className="size-1.5" />
      {AREA_BY_ID[area]?.label}
    </span>
  )
}

export function AreaFilter({
  value,
  onChange,
  areas = AREAS.map((a) => a.id),
}: {
  value: AreaId | 'all'
  onChange: (v: AreaId | 'all') => void
  areas?: AreaId[]
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(['all', ...areas] as (AreaId | 'all')[]).map((a) => (
        <button
          key={a}
          onClick={() => onChange(a)}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition',
            value === a
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
          )}
        >
          {a !== 'all' && <AreaDot area={a} className="size-1.5" />}
          {a === 'all' ? 'Alle' : AREA_BY_ID[a].label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Toast

interface ToastState {
  msg: string | null
  href?: string
  linkLabel?: string
  show: (msg: string, href?: string, linkLabel?: string) => void
  hide: () => void
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
export const useToast = create<ToastState>((set) => ({
  msg: null,
  show: (msg, href, linkLabel) => {
    if (toastTimer) clearTimeout(toastTimer)
    set({ msg, href, linkLabel })
    toastTimer = setTimeout(() => set({ msg: null }), 3500)
  },
  hide: () => set({ msg: null }),
}))

export function Toaster() {
  const { msg, href, linkLabel, hide } = useToast()
  if (!msg) return null
  return (
    <div className="no-print fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
      <div className="toast-in flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg dark:bg-white dark:text-slate-900">
        <Icon name="check" className="size-4 text-emerald-400 dark:text-emerald-600" />
        <span>{msg}</span>
        {href && (
          <Link to={href} onClick={hide} className="font-semibold underline underline-offset-2">
            {linkLabel ?? 'Öffnen'}
          </Link>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Personen

export function PersonSelect({
  value,
  onChange,
  placeholder = '— niemand —',
  className,
}: {
  value: string | null | undefined
  onChange: (id: string | null) => void
  placeholder?: string
  className?: string
}) {
  const people = useStufe((s) => s.people)
  const sorted = useMemo(() => [...people].sort((a, b) => a.name.localeCompare(b.name, 'de')), [people])
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      className={cx(
        'h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900',
        className,
      )}
    >
      <option value="">{placeholder}</option>
      {sorted.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}

/** Mehrfachauswahl von Personen mit Suche und Schnellauswahl nach Tags. */
export function PeoplePicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const people = useStufe((s) => s.people)
  const [q, setQ] = useState('')
  const selected = new Set(value)
  const tags = useMemo(() => [...new Set(people.flatMap((p) => p.tags))].sort(), [people])
  const list = useMemo(
    () =>
      [...people]
        .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.tags.some((t) => t.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)) || a.name.localeCompare(b.name, 'de')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, q, value],
  )
  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((x) => x !== id) : [...value, id])

  if (people.length === 0)
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:bg-slate-800/60">
        Noch keine Personen –{' '}
        <Link to="/stufe" className="font-medium text-brand-600 hover:underline">
          Stufenliste anlegen
        </Link>
      </p>
    )

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 p-2 dark:border-slate-800">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Suchen …"
          className="h-8 min-w-24 flex-1 rounded-md bg-transparent px-2 text-sm outline-none"
        />
        {tags.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange([...new Set([...value, ...people.filter((p) => p.tags.includes(t)).map((p) => p.id)])])}
            className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            title={`Alle mit Tag „${t}“ hinzufügen`}
          >
            + {t}
          </button>
        ))}
        {value.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="text-[11px] text-slate-500 hover:underline">
            leeren
          </button>
        )}
      </div>
      <ul className="max-h-56 overflow-y-auto p-1">
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
              <input type="checkbox" className="size-4 accent-brand-600" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
              <span className="flex-1">{p.name}</span>
              <span className="truncate text-[11px] text-slate-400">{[p.instrument, ...p.tags].filter(Boolean).join(' · ')}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800">{value.length} ausgewählt</div>
    </div>
  )
}

export function Initials({ person, className }: { person: Person | undefined; className?: string }) {
  const name = person?.name ?? '?'
  const ini = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <span
      title={name}
      className={cx(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-900',
        className,
      )}
    >
      {ini}
    </span>
  )
}

export function AvatarStack({ ids, max = 5 }: { ids: string[]; max?: number }) {
  const people = useStufe((s) => s.people)
  if (ids.length === 0) return <span className="text-xs text-slate-400">niemand</span>
  return (
    <span className="flex items-center -space-x-1.5">
      {ids.slice(0, max).map((id) => (
        <Initials key={id} person={people.find((p) => p.id === id)} />
      ))}
      {ids.length > max && <span className="pl-2.5 text-xs text-slate-500">+{ids.length - max}</span>}
    </span>
  )
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- Farbwahl

const SWATCHES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--cat-${n})`).concat('var(--cat-other)')

/** Farbe aus der validierten Palette wählen (Aufklapp-Menü, liegt über Dialogen und wird nicht abgeschnitten). */
export function SwatchPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (pos) return setPos(null)
    const r = e.currentTarget.getBoundingClientRect()
    const h = 120
    setPos({ top: r.bottom + h + 8 > window.innerHeight ? r.top - h - 4 : r.bottom + 4, left: Math.min(r.left, window.innerWidth - 136) })
  }
  return (
    <>
      <button type="button" onClick={toggle} className="block size-8 shrink-0 rounded-lg ring-1 ring-slate-200 dark:ring-slate-700" style={{ background: value }} aria-label="Farbe wählen" aria-expanded={!!pos} />
      {pos && (
        <>
          <div className="fixed inset-0 z-[80]" onClick={() => setPos(null)} />
          <div className="fixed z-[81] grid w-max grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900" style={pos}>
            {(SWATCHES.includes(value) ? SWATCHES : [value, ...SWATCHES]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  onChange(c)
                  setPos(null)
                }}
                className={cx('size-8 rounded-md', c === value && 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900')}
                style={{ background: c }}
                aria-label={c === 'var(--cat-other)' ? 'Grau' : `Farbe ${c.replace(/\D/g, '') || ''}`}
              />
            ))}
          </div>
        </>
      )}
    </>
  )
}
