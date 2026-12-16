/** Gewohnheiten: abhaken, Serien, Verlauf, Check-in (Stimmung, Energie, Schlaf) und erkannte Zusammenhänge. */
import { useMemo, useState } from 'react'
import { HABIT_SUGGESTIONS, useLeben, type Habit, type HabitSchedule } from '../store/leben'
import { useStore } from '../store/store'
import { bestStreak, completionRate, findInsights, habitStreak, isDone, isScheduled, weekCount } from '../lib/habits'
import { minutesByDay } from '../lib/study'
import { addDays, formatDay, todayISO } from '../lib/dates'
import { CheckIn, HabitHeatmap, HabitToggle, MOODS, MoodCalendar, SleepBars, WeekStrip } from '../components/leben'
import { SwatchPicker } from '../components/kit'
import { Icon } from '../components/Icon'
import { Button, Card, Field, IconButton, Modal, PageHeader, Select, Stat, Tabs, TextInput, cx } from '../components/ui'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

export function scheduleText(s: HabitSchedule) {
  if (s.kind === 'daily') return 'täglich'
  if (s.kind === 'weekly') return `${s.times}× pro Woche`
  const order = [1, 2, 3, 4, 5, 6, 0]
  const days = order.filter((d) => s.days.includes(d))
  if (days.length === 5 && !s.days.includes(0) && !s.days.includes(6)) return 'Mo–Fr'
  return days.map((d) => WD[d]).join(', ')
}

export function Gewohnheiten() {
  const habits = useLeben((s) => s.habits)
  const log = useLeben((s) => s.habitLog)
  const days = useLeben((s) => s.days)
  const addHabit = useLeben((s) => s.addHabit)
  const sessions = useStore((s) => s.sessions)
  const today = todayISO()
  const [date, setDate] = useState(today)
  const [editing, setEditing] = useState<Habit | 'new' | null>(null)
  const [detail, setDetail] = useState<Habit | null>(null)
  const [view, setView] = useState<'diagramm' | 'tabelle'>('diagramm')

  const active = habits.filter((h) => !h.archived)
  const dueToday = active.filter((h) => isScheduled(h, date) && (h.schedule.kind !== 'weekly' || weekCount(h, log, date) < h.schedule.times || isDone(h, log, date)))
  const doneToday = dueToday.filter((h) => isDone(h, log, date)).length
  const insights = useMemo(() => findInsights({ habits, log, days, studyByDay: minutesByDay(sessions) }, today), [habits, log, days, sessions, today])

  return (
    <div>
      <PageHeader
        title="Gewohnheiten"
        subtitle={active.length ? `${doneToday} von ${dueToday.length} ${date === today ? 'heute' : 'an diesem Tag'} geschafft` : 'Kleine Dinge, jeden Tag – Kompass zählt die Serien.'}
        actions={
          <>
            <Tabs
              value={date === today ? 'heute' : 'gestern'}
              onChange={(v) => setDate(v === 'heute' ? today : addDays(today, -1))}
              tabs={[
                { value: 'heute', label: 'Heute' },
                { value: 'gestern', label: 'Gestern nachtragen' },
              ]}
            />
            <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>
              Gewohnheit
            </Button>
          </>
        }
      />

      <Card title={date === today ? 'Wie geht’s dir heute?' : `Check-in für ${formatDay(date)}`} icon="sun" className="mb-6">
        <CheckIn date={date} />
      </Card>

      {active.length === 0 ? (
        <Card title="Womit willst du anfangen?" icon="sparkles" className="mb-6">
          <p className="mb-3 text-sm text-slate-500">Ein Klick legt die Gewohnheit an – Ziel und Rhythmus kannst du danach ändern. Lieber klein anfangen: zwei, drei Dinge reichen.</p>
          <div className="flex flex-wrap gap-2">
            {HABIT_SUGGESTIONS.map((s) => (
              <button
                key={s.name}
                onClick={() => addHabit({ ...s })}
                className="rounded-full bg-slate-100 px-3 py-1.5 text-sm hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                {s.emoji} {s.name} <span className="text-xs text-slate-500">· {scheduleText(s.schedule)}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : (
        <ul className="mb-6 divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white dark:divide-slate-800 dark:border-slate-800/80 dark:bg-slate-900/70">
          {active.map((h) => {
            const streak = habitStreak(h, log, today)
            const planned = isScheduled(h, date)
            const wk = h.schedule.kind === 'weekly' ? weekCount(h, log, date) : null
            return (
              <li key={h.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3', !planned && 'opacity-60')}>
                <HabitToggle habit={h} date={date} />
                <button onClick={() => setDetail(h)} className="min-w-0 flex-1 text-left">
                  <div className="truncate font-medium">
                    <span className="mr-1.5">{h.emoji}</span>
                    {h.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {scheduleText(h.schedule)}
                    {h.target > 1 && ` · Ziel ${h.target} ${h.unit}`}
                    {wk != null && h.schedule.kind === 'weekly' && ` · diese Woche ${wk}/${h.schedule.times}`}
                    {!planned && ' · heute frei'}
                  </div>
                </button>
                <div className="order-last basis-full pl-12 sm:order-none sm:basis-auto sm:pl-0">
                  <WeekStrip habit={h} today={today} />
                </div>
                <span className={cx('tabular flex w-14 items-center justify-end gap-1 text-sm font-semibold', streak ? 'text-orange-600 dark:text-orange-400' : 'text-slate-400')} title={h.schedule.kind === 'weekly' ? 'Wochen in Folge' : 'Tage in Folge'}>
                  <Icon name="flame" className="size-4" />
                  {streak}
                  <span className="text-[10px] font-normal">{h.schedule.kind === 'weekly' ? 'W' : 'T'}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="-mt-4 mb-6">
        <PausedHabits />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Stimmung & Schlaf" icon="moon">
          <div className="-mt-1 mb-3">
            <Tabs
              value={view}
              onChange={setView}
              tabs={[
                { value: 'diagramm', label: 'Diagramm' },
                { value: 'tabelle', label: 'Tabelle' },
              ]}
            />
          </div>
          {view === 'diagramm' ? (
            <div className="space-y-5">
              <MoodCalendar weeks={12} end={today} />
              <SleepBars days={14} end={today} />
            </div>
          ) : (
            <CheckinTable today={today} />
          )}
        </Card>
        <Card title="Was Kompass bemerkt" icon="sparkles">
          {insights.length === 0 ? (
            <p className="text-sm text-slate-500">
              Noch zu wenig Daten. Nach etwa zwei Wochen mit Check-ins und abgehakten Gewohnheiten zeigt Kompass hier Zusammenhänge – z. B. ob du an Sporttagen länger lernst oder nach mehr Schlaf besser drauf bist.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {insights.slice(0, 5).map((i) => (
                <li key={i.id} className="flex gap-2 text-sm">
                  <Icon name="zap" className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  {i.text}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-slate-500">Zusammenhänge, keine Beweise: Kompass vergleicht nur Tage mit und ohne – Ursache und Wirkung kann es nicht trennen.</p>
        </Card>
      </div>

      {editing && <HabitEditor habit={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {detail && (
        <HabitDetail
          habit={habits.find((h) => h.id === detail.id) ?? detail}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setEditing(detail)
            setDetail(null)
          }}
        />
      )}
    </div>
  )
}

function CheckinTable({ today }: { today: string }) {
  const days = useLeben((s) => s.days)
  const dates = Array.from({ length: 30 }, (_, i) => addDays(today, -i)).filter((d) => days[d])
  if (!dates.length) return <p className="text-sm text-slate-500">Noch keine Check-ins.</p>
  return (
    <div className="max-h-80 overflow-y-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white text-left text-xs text-slate-500 dark:bg-slate-900">
          <tr>
            <th className="py-1 font-medium">Tag</th>
            <th className="py-1 font-medium">Stimmung</th>
            <th className="py-1 font-medium">Energie</th>
            <th className="py-1 text-right font-medium">Schlaf</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {dates.map((d) => {
            const c = days[d]
            return (
              <tr key={d} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1">{formatDay(d)}</td>
                <td className="py-1">{c.mood ? `${MOODS[c.mood - 1].emoji} ${MOODS[c.mood - 1].label}` : '–'}</td>
                <td className="py-1">{c.energy ? `${c.energy}/5` : '–'}</td>
                <td className="py-1 text-right">{c.sleep != null ? `${c.sleep.toLocaleString('de-DE')} h` : '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function HabitDetail({ habit, onClose, onEdit }: { habit: Habit; onClose: () => void; onEdit: () => void }) {
  const log = useLeben((s) => s.habitLog)
  const today = todayISO()
  const rate = completionRate(habit, log, today, 30)
  const unit = habit.schedule.kind === 'weekly' ? 'Wochen' : 'Tage'
  return (
    <Modal
      open
      onClose={onClose}
      title={`${habit.emoji} ${habit.name}`}
      wide
      footer={
        <>
          <Button icon="edit" onClick={onEdit}>
            Bearbeiten
          </Button>
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <div className="mb-5 grid grid-cols-3 gap-4">
        <Stat label="Aktuelle Serie" value={`${habitStreak(habit, log, today)} ${unit}`} />
        <Stat label="Beste Serie" value={`${bestStreak(habit, log, today)} ${unit}`} />
        <Stat label="Quote 30 Tage" value={rate == null ? '–' : `${Math.round(rate * 100)} %`} />
      </div>
      <HabitHeatmap habit={habit} weeks={26} end={today} />
      <p className="mt-3 text-xs text-slate-500">
        {scheduleText(habit.schedule)}
        {habit.target > 1 && ` · Ziel ${habit.target} ${habit.unit} pro Tag`} · seit {formatDay(habit.createdAt)}
      </p>
    </Modal>
  )
}

function HabitEditor({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const add = useLeben((s) => s.addHabit)
  const update = useLeben((s) => s.updateHabit)
  const remove = useLeben((s) => s.removeHabit)
  const move = useLeben((s) => s.moveHabit)
  const count = useLeben((s) => s.habits.length)
  const [f, setF] = useState({
    name: habit?.name ?? '',
    emoji: habit?.emoji ?? '✨',
    color: habit?.color ?? `var(--cat-${Math.min(8, count + 1)})`,
    schedule: habit?.schedule ?? ({ kind: 'daily' } as HabitSchedule),
    amount: (habit?.target ?? 1) > 1,
    target: habit?.target ?? 1,
    unit: habit?.unit ?? 'min',
  })
  const [confirm, setConfirm] = useState(false)
  const save = () => {
    const data = { name: f.name.trim(), emoji: f.emoji || '✓', color: f.color, schedule: f.schedule, target: f.amount ? Math.max(2, f.target) : 1, unit: f.amount ? f.unit : '' }
    if (habit) update(habit.id, data)
    else add(data)
    onClose()
  }
  const days = f.schedule.kind === 'days' ? f.schedule.days : []
  return (
    <Modal
      open
      onClose={onClose}
      title={habit ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'}
      footer={
        <>
          {habit &&
            (confirm ? (
              <Button
                variant="danger"
                onClick={() => {
                  remove(habit.id)
                  onClose()
                }}
              >
                Mit Verlauf löschen
              </Button>
            ) : (
              <Button variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
                Löschen
              </Button>
            ))}
          {habit && (
            <Button
              variant="ghost"
              onClick={() => {
                update(habit.id, { archived: true })
                onClose()
              }}
            >
              Pausieren
            </Button>
          )}
          <Button variant="primary" disabled={!f.name.trim()} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-end gap-2">
          <div className="w-16">
            <Field label="Symbol">
              <TextInput value={f.emoji} onChange={(e) => setF({ ...f, emoji: [...e.target.value].slice(-2).join('') })} className="text-center text-lg" />
            </Field>
          </div>
          <div className="flex-1">
            <Field label="Name">
              <TextInput autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="z. B. Lesen" />
            </Field>
          </div>
          <SwatchPicker value={f.color} onChange={(c) => setF({ ...f, color: c })} />
        </div>
        <Field label="Rhythmus">
          <Select
            value={f.schedule.kind}
            onChange={(e) => {
              const k = e.target.value as HabitSchedule['kind']
              setF({ ...f, schedule: k === 'daily' ? { kind: 'daily' } : k === 'days' ? { kind: 'days', days: [1, 2, 3, 4, 5] } : { kind: 'weekly', times: 3 } })
            }}
          >
            <option value="daily">jeden Tag</option>
            <option value="days">an bestimmten Wochentagen</option>
            <option value="weekly">x-mal pro Woche</option>
          </Select>
        </Field>
        {f.schedule.kind === 'days' && (
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setF({ ...f, schedule: { kind: 'days', days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] } })}
                className={cx('h-8 flex-1 rounded-lg text-xs font-medium', days.includes(d) ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800')}
              >
                {WD[d]}
              </button>
            ))}
          </div>
        )}
        {f.schedule.kind === 'weekly' && (
          <div className="flex items-center gap-2 text-sm">
            <TextInput type="number" min={1} max={7} value={f.schedule.times} onChange={(e) => setF({ ...f, schedule: { kind: 'weekly', times: Math.min(7, Math.max(1, Number(e.target.value) || 1)) } })} className="w-20" />
            mal pro Woche
          </div>
        )}
        <div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setF({ ...f, amount: false })} className={cx('flex-1 rounded-lg py-2 text-sm', !f.amount ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800')}>
              Abhaken
            </button>
            <button type="button" onClick={() => setF({ ...f, amount: true, target: Math.max(f.target, 15) })} className={cx('flex-1 rounded-lg py-2 text-sm', f.amount ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800')}>
              Menge zählen
            </button>
          </div>
          {f.amount && (
            <div className="mt-2 flex items-center gap-2 text-sm">
              Ziel pro Tag
              <TextInput type="number" min={2} value={f.target} onChange={(e) => setF({ ...f, target: Math.max(2, Number(e.target.value) || 2) })} className="w-20" />
              <TextInput value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} className="w-28" placeholder="min, Seiten …" />
            </div>
          )}
        </div>
        {habit && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" icon="arrowUp" onClick={() => move(habit.id, -1)}>
              nach oben
            </Button>
            <Button size="sm" variant="ghost" icon="arrowDown" onClick={() => move(habit.id, 1)}>
              nach unten
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Pausierte Gewohnheiten wieder aktivieren (unter der Liste). */
export function PausedHabits() {
  const habits = useLeben((s) => s.habits).filter((h) => h.archived)
  const update = useLeben((s) => s.updateHabit)
  if (!habits.length) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      Pausiert:
      {habits.map((h) => (
        <span key={h.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
          {h.emoji} {h.name}
          <IconButton icon="play" label="Wieder aktivieren" onClick={() => update(h.id, { archived: false })} />
        </span>
      ))}
    </div>
  )
}
