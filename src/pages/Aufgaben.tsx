/** Zentrale Aufgabenliste für alle Bereiche, gruppiert nach Fälligkeit. */
import { useMemo, useState } from 'react'
import { type AreaId } from '../lib/areas'
import { addDays, todayISO, weekStart } from '../lib/dates'
import { useCore, type Task } from '../store/core'
import { AreaFilter } from '../components/kit'
import { QuickAdd, TaskEditor, TaskRow } from '../components/tasks'
import { EmptyState, PageHeader, Tabs } from '../components/ui'

type View = 'offen' | 'erledigt'

export function Aufgaben() {
  const tasks = useCore((s) => s.tasks)
  const [area, setArea] = useState<AreaId | 'all'>('all')
  const [view, setView] = useState<View>('offen')
  const [open, setOpen] = useState<Task | null>(null)
  const today = todayISO()
  const endOfWeek = addDays(weekStart(today), 6)

  const groups = useMemo(() => {
    const list = tasks.filter((t) => area === 'all' || t.area === area)
    if (view === 'erledigt')
      return [{ title: 'Erledigt', items: list.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')) }]
    const openList = list
      .filter((t) => t.status !== 'done')
      .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))
    return [
      { title: 'Überfällig', items: openList.filter((t) => t.due && t.due < today) },
      { title: 'Heute', items: openList.filter((t) => t.due === today) },
      { title: 'Diese Woche', items: openList.filter((t) => t.due && t.due > today && t.due <= endOfWeek) },
      { title: 'Später', items: openList.filter((t) => t.due && t.due > endOfWeek) },
      { title: 'Ohne Datum', items: openList.filter((t) => !t.due) },
    ].filter((g) => g.items.length)
  }, [tasks, area, view, today, endOfWeek])

  const openCount = tasks.filter((t) => t.status !== 'done' && (area === 'all' || t.area === area)).length

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Aufgaben"
        subtitle={`${openCount} offen · aus allen Bereichen. Tipp: „#konzert“, „#abi“, „!“ und Datumsangaben wie „morgen“ oder „Fr“ werden erkannt.`}
      />
      <div className="space-y-4">
        <QuickAdd defaultArea={area === 'all' ? 'privat' : area} autoFocus />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AreaFilter value={area} onChange={setArea} />
          <Tabs
            value={view}
            onChange={setView}
            tabs={[
              { value: 'offen', label: 'Offen' },
              { value: 'erledigt', label: 'Erledigt' },
            ]}
          />
        </div>
        {groups.length === 0 ? (
          <EmptyState icon="checkSquare" title={view === 'offen' ? 'Nichts zu tun' : 'Noch nichts erledigt'}>
            {view === 'offen' && 'Oben eintippen und mit Enter anlegen.'}
          </EmptyState>
        ) : (
          groups.map((g) => (
            <section key={g.title}>
              <h2 className={`mb-1 px-2 text-xs font-semibold tracking-wider uppercase ${g.title === 'Überfällig' ? 'text-rose-500' : 'text-slate-500'}`}>
                {g.title} <span className="font-normal text-slate-400">{g.items.length}</span>
              </h2>
              <ul className="rounded-2xl border border-slate-200/70 bg-white p-1.5 dark:border-slate-800/80 dark:bg-slate-900/70">
                {g.items.map((t) => (
                  <TaskRow key={t.id} task={t} onOpen={() => setOpen(t)} showArea={area === 'all'} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      {open && <TaskEditor task={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
