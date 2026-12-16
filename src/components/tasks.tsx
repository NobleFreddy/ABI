/** Aufgaben: Zeile, Bearbeiten-Dialog, Schnell-Eingabe. */
import { useState } from 'react'
import { AREAS, type AreaId } from '../lib/areas'
import { daysBetween, formatShort, todayISO } from '../lib/dates'
import { createFromParsed, describeParsed, parseInput } from '../lib/create'
import { useCore, type Task, type TaskStatus } from '../store/core'
import { useStufe } from '../store/stufe'
import { TASK_CATEGORIES } from '../store/konzert'
import { SUBJECTS } from '../content/subjects'
import { AreaDot, PersonSelect, useToast } from './kit'
import { Icon } from './Icon'
import { SCHOOL_TASK_CATEGORIES, SchoolSubjectSelect, SubjectChip, useSubjectMap } from './schule'
import { Button, Field, IconButton, Modal, Select, TextArea, TextInput, cx } from './ui'

export const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'Offen', doing: 'In Arbeit', done: 'Erledigt' }

export function dueLabel(due: string | undefined, today = todayISO()) {
  if (!due) return null
  const d = daysBetween(today, due)
  if (d < 0) return { text: d === -1 ? 'gestern' : `vor ${-d} T.`, tone: 'overdue' as const }
  if (d === 0) return { text: 'heute', tone: 'today' as const }
  if (d === 1) return { text: 'morgen', tone: 'soon' as const }
  if (d < 7) return { text: formatShort(due), tone: 'soon' as const }
  return { text: formatShort(due), tone: 'later' as const }
}

export function TaskRow({ task, onOpen, showArea = true }: { task: Task; onOpen: () => void; showArea?: boolean }) {
  const toggle = useCore((s) => s.toggleTask)
  const people = useStufe((s) => s.people)
  const subjects = useSubjectMap()
  const due = dueLabel(task.due)
  const done = task.status === 'done'
  const sub = task.subtasks ?? []
  return (
    <li className="group flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
      <button
        onClick={() => toggle(task.id)}
        aria-label={done ? 'Als offen markieren' : 'Erledigt'}
        className={cx(
          'mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 transition',
          done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600',
        )}
      >
        {done && <Icon name="check" className="size-3" strokeWidth={3} />}
      </button>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <div className={cx('text-sm', done && 'text-slate-400 line-through')}>
          {task.priority === 1 && !done && <span className="mr-1 font-bold text-rose-500">!</span>}
          {task.title}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          {showArea && (
            <span className="flex items-center gap-1">
              <AreaDot area={task.area} className="size-1.5" />
              {AREAS.find((a) => a.id === task.area)?.label}
            </span>
          )}
          {task.status === 'doing' && <span className="text-amber-600">in Arbeit</span>}
          {task.courseId && <SubjectChip subject={subjects.get(task.courseId)} className="py-0 text-[10px]" />}
          {task.category && <span>{task.category}</span>}
          {task.assigneeId && <span>→ {people.find((p) => p.id === task.assigneeId)?.name ?? '?'}</span>}
          {sub.length > 0 && (
            <span>
              {sub.filter((s) => s.done).length}/{sub.length} Schritte
            </span>
          )}
        </div>
      </button>
      {due && !done && (
        <span
          className={cx(
            'tabular shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium',
            due.tone === 'overdue' && 'bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300',
            due.tone === 'today' && 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
            due.tone === 'soon' && 'text-slate-600 dark:text-slate-300',
            due.tone === 'later' && 'text-slate-400',
          )}
        >
          {due.text}
        </span>
      )}
    </li>
  )
}

export function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const update = useCore((s) => s.updateTask)
  const remove = useCore((s) => s.removeTask)
  const [newSub, setNewSub] = useState('')
  const t = useCore((s) => s.tasks.find((x) => x.id === task.id)) ?? task
  const sub = t.subtasks ?? []
  return (
    <Modal
      open
      onClose={onClose}
      title="Aufgabe"
      footer={
        <>
          <Button
            variant="ghost"
            icon="trash"
            onClick={() => {
              remove(t.id)
              onClose()
            }}
          >
            Löschen
          </Button>
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <TextInput value={t.title} onChange={(e) => update(t.id, { title: e.target.value })} className="text-base font-medium" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bereich">
            <Select value={t.area} onChange={(e) => update(t.id, { area: e.target.value as AreaId })}>
              {AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={t.status} onChange={(e) => useCore.getState().setTaskStatus(t.id, e.target.value as TaskStatus)}>
              {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fällig">
            <TextInput type="date" value={t.due ?? ''} onChange={(e) => update(t.id, { due: e.target.value || undefined })} />
          </Field>
          <Field label="Priorität">
            <Select value={t.priority} onChange={(e) => update(t.id, { priority: Number(e.target.value) as 1 | 2 | 3 })}>
              <option value={1}>wichtig</option>
              <option value={2}>normal</option>
              <option value={3}>irgendwann</option>
            </Select>
          </Field>
          {(t.area === 'konzert' || t.area === 'stufe') && (
            <>
              <Field label="Kategorie">
                <Select value={t.category ?? ''} onChange={(e) => update(t.id, { category: e.target.value || undefined })}>
                  <option value="">—</option>
                  {TASK_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Verantwortlich">
                <PersonSelect value={t.assigneeId} onChange={(id) => update(t.id, { assigneeId: id })} />
              </Field>
            </>
          )}
          {t.area === 'schule' && (
            <>
              <Field label="Art">
                <Select value={t.category ?? ''} onChange={(e) => update(t.id, { category: e.target.value || undefined })}>
                  <option value="">—</option>
                  {SCHOOL_TASK_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Fach">
                <SchoolSubjectSelect value={t.courseId} onChange={(id) => update(t.id, { courseId: id })} />
              </Field>
            </>
          )}
          {t.area === 'abi' && (
            <Field label="Fach">
              <Select value={t.subjectId ?? ''} onChange={(e) => update(t.id, { subjectId: (e.target.value || null) as Task['subjectId'] })}>
                <option value="">—</option>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">Teilschritte</div>
          <ul className="space-y-1">
            {sub.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-600"
                  checked={s.done}
                  onChange={() => update(t.id, { subtasks: sub.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}
                />
                <span className={cx('flex-1', s.done && 'text-slate-400 line-through')}>{s.title}</span>
                <IconButton icon="x" label="Entfernen" onClick={() => update(t.id, { subtasks: sub.filter((x) => x.id !== s.id) })} />
              </li>
            ))}
          </ul>
          <form
            className="mt-1 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newSub.trim()) return
              update(t.id, { subtasks: [...sub, { id: crypto.randomUUID?.() ?? String(Date.now()), title: newSub.trim(), done: false }] })
              setNewSub('')
            }}
          >
            <TextInput value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="+ Teilschritt" className="h-8" />
          </form>
        </div>
        <Field label="Notizen">
          <TextArea value={t.notes ?? ''} onChange={(e) => update(t.id, { notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

/** Eingabezeile mit Schnellerfassung („Plakate drucken morgen #konzert !“). */
export function QuickAdd({
  defaultArea = 'privat',
  placeholder = 'Neue Aufgabe oder Termin … z. B. „Plakate drucken Fr #konzert“',
  autoFocus,
}: {
  defaultArea?: AreaId
  placeholder?: string
  autoFocus?: boolean
}) {
  const [text, setText] = useState('')
  const show = useToast((s) => s.show)
  const parsed = text.trim() ? parseInput(text, defaultArea) : null
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!parsed || !parsed.title) return
        const r = createFromParsed(parsed)
        show(r.msg, r.href)
        setText('')
      }}
      className="rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-500/15 dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-center gap-2">
        <Icon name="plus" className="size-4 text-slate-400" />
        <input
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
        {parsed && (
          <button type="submit" className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-white dark:text-slate-900">
            Anlegen ↵
          </button>
        )}
      </div>
      {parsed && <div className="pb-0.5 pl-6 text-[11px] text-slate-500">→ {describeParsed(parsed)}</div>}
    </form>
  )
}
