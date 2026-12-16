/** Aufgaben-Board fürs Abikonzert: Offen → In Arbeit → Erledigt, mit Kategorien und Verantwortlichen. */
import { useState } from 'react'
import { useCore, type Task, type TaskStatus } from '../../store/core'
import { useStufe } from '../../store/stufe'
import { TASK_CATEGORIES } from '../../store/konzert'
import { PersonSelect, Initials } from '../../components/kit'
import { STATUS_LABEL, TaskEditor, dueLabel } from '../../components/tasks'
import { Button, PageHeader, Select, TextInput, cx } from '../../components/ui'

const COLS: TaskStatus[] = ['todo', 'doing', 'done']

export function KonzertAufgaben() {
  const tasks = useCore((s) => s.tasks).filter((t) => t.area === 'konzert')
  const add = useCore((s) => s.addTask)
  const setStatus = useCore((s) => s.setTaskStatus)
  const people = useStufe((s) => s.people)
  const [cat, setCat] = useState('')
  const [who, setWho] = useState<string | null>(null)
  const [open, setOpen] = useState<Task | null>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', category: 'Orga', assigneeId: null as string | null, due: '' })

  const list = tasks.filter((t) => (!cat || t.category === cat) && (!who || t.assigneeId === who))

  return (
    <div>
      <PageHeader title="Aufgaben fürs Konzert" subtitle={`${tasks.filter((t) => t.status !== 'done').length} offen · Karten zwischen den Spalten ziehen`} />
      <form
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_11rem_9rem_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          if (!form.title.trim()) return
          add({ title: form.title.trim(), area: 'konzert', category: form.category, assigneeId: form.assigneeId, due: form.due || undefined })
          setForm({ ...form, title: '', due: '' })
        }}
      >
        <div className="col-span-2 sm:col-span-1">
          <TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Neue Aufgabe, z. B. Plakate drucken" />
        </div>
        <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {TASK_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <PersonSelect value={form.assigneeId} onChange={(id) => setForm({ ...form, assigneeId: id })} placeholder="— verantwortlich —" />
        <TextInput type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
        <Button type="submit" variant="primary" icon="plus" disabled={!form.title.trim()}>
          Anlegen
        </Button>
      </form>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-44">
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Alle Kategorien</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div className="w-52">
          <PersonSelect value={who} onChange={setWho} placeholder="Alle Personen" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLS.map((col) => {
          const items = list.filter((t) => t.status === col).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
          return (
            <div
              key={col}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (drag) setStatus(drag, col)
                setDrag(null)
              }}
              className="min-h-40 rounded-2xl bg-slate-100/70 p-2 dark:bg-slate-900/50"
            >
              <div className="mb-2 flex items-center justify-between px-1.5 text-xs font-semibold text-slate-500">
                <span>{STATUS_LABEL[col]}</span>
                <span>{items.length}</span>
              </div>
              <ul className="space-y-2">
                {items.map((t) => {
                  const due = dueLabel(t.due)
                  const person = people.find((p) => p.id === t.assigneeId)
                  return (
                    <li
                      key={t.id}
                      draggable
                      onDragStart={() => setDrag(t.id)}
                      onClick={() => setOpen(t)}
                      className={cx(
                        'cursor-pointer rounded-xl border border-slate-200/70 bg-white p-3 text-sm shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900',
                        drag === t.id && 'opacity-40',
                      )}
                    >
                      <div className={cx('font-medium', t.status === 'done' && 'text-slate-400 line-through')}>{t.title}</div>
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                        {t.category && <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{t.category}</span>}
                        {due && t.status !== 'done' && <span className={cx(due.tone === 'overdue' && 'text-rose-600', due.tone === 'today' && 'text-amber-600')}>{due.text}</span>}
                        <span className="ml-auto">{person && <Initials person={person} />}</span>
                      </div>
                      <div className="mt-2 flex gap-1 md:hidden">
                        {COLS.filter((c) => c !== col).map((c) => (
                          <button
                            key={c}
                            onClick={(e) => {
                              e.stopPropagation()
                              setStatus(t.id, c)
                            }}
                            className="rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-slate-800"
                          >
                            → {STATUS_LABEL[c]}
                          </button>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
      {open && <TaskEditor task={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
