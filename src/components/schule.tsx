/** Bausteine für den Bereich Schule: Fach-Chip, Fachauswahl, Stundenplan-Kontext. */
import { useMemo } from 'react'
import { useSchule, type SchoolSubject } from '../store/schule'
import type { TimetableCtx } from '../lib/schule'
import { cx } from './ui'

export const SCHOOL_TASK_CATEGORIES = ['Hausaufgabe', 'Lernen', 'Referat', 'Abgabe', 'Mitbringen', 'Sonstiges']

/** Stundenplan, Zeiten, Ferien und Einstellungen in einem Objekt (für lib/schule). */
export function useTimetable(): TimetableCtx {
  const lessons = useSchule((s) => s.lessons)
  const periods = useSchule((s) => s.periods)
  const holidays = useSchule((s) => s.holidays)
  const settings = useSchule((s) => s.settings)
  return useMemo(() => ({ lessons, periods, holidays, settings }), [lessons, periods, holidays, settings])
}

export function useSubjectMap() {
  const subjects = useSchule((s) => s.subjects)
  return useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects])
}

export function SubjectChip({ subject, className }: { subject: SchoolSubject | undefined; className?: string }) {
  if (!subject) return null
  return (
    <span
      className={cx('inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', className)}
      style={{ background: `color-mix(in srgb, ${subject.color} 16%, transparent)`, color: subject.color }}
      title={subject.name}
    >
      {subject.short || subject.name.slice(0, 3)}
    </span>
  )
}

export function SchoolSubjectSelect({
  value,
  onChange,
  placeholder = '— Fach —',
  className,
}: {
  value: string | null | undefined
  onChange: (id: string | null) => void
  placeholder?: string
  className?: string
}) {
  const subjects = useSchule((s) => s.subjects)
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
      {subjects.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  )
}
