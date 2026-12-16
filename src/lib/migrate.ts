/**
 * Einmalige Übernahme: Termine und To-dos aus dem alten Abi-Cockpit wandern in den
 * zentralen Kalender bzw. die zentrale Aufgabenliste (Bereich „Abi“).
 * Die alten Einträge bleiben im Abi-Speicher als Sicherung erhalten.
 */
import { useStore } from '../store/store'
import { useCore } from '../store/core'

export function migrateAbiAgenda() {
  const core = useCore.getState()
  if (core.meta.migratedFromAbi) return
  const abi = useStore.getState()
  for (const t of abi.todos) {
    core.addTask({
      title: t.title,
      area: 'abi',
      status: t.done ? 'done' : 'todo',
      priority: t.priority,
      due: t.due,
      subjectId: t.subjectId ?? null,
      createdAt: t.createdAt,
      doneAt: t.doneAt,
    })
  }
  for (const e of abi.events) {
    core.addEvent({
      title: e.title,
      date: e.date,
      time: e.time,
      area: 'abi',
      type: e.type,
      subjectId: e.subjectId ?? null,
      notes: e.notes,
    })
  }
  useCore.getState().markMigrated()
}
