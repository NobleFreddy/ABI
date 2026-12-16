/** Stundenplan: Wochenraster (auch A/B-Wochen), Fächer, Stundenzeiten, Ferien. */
import { useSearchParams } from 'react-router'
import { useState } from 'react'
import { useSchule, colorForIndex, type Lesson, type WeekKind } from '../../store/schule'
import { useStore } from '../../store/store'
import { currentLesson, isoDay, lessonsOn, weekType, weeklyHours } from '../../lib/schule'
import { addDays, formatShort, isoWeek, todayISO, weekStart } from '../../lib/dates'
import { useTimetable } from '../../components/schule'
import { SwatchPicker, useToast } from '../../components/kit'
import { Badge, Button, Card, Checkbox, EmptyState, Field, IconButton, Modal, PageHeader, Select, Tabs, TextInput, cx } from '../../components/ui'

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr']

export function Stundenplan() {
  const subjects = useSchule((s) => s.subjects)
  const lessons = useSchule((s) => s.lessons)
  const periods = useSchule((s) => s.periods)
  const settings = useSchule((s) => s.settings)
  const ctx = useTimetable()
  const today = todayISO()
  const thisWeek = settings.abWeeks ? weekType(today, settings) : 'A'
  const [week, setWeek] = useState<'A' | 'B'>(thisWeek)
  const [edit, setEdit] = useState<{ day: number; period: number; lesson?: Lesson } | null>(null)
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const dialog = tab === 'faecher' || tab === 'zeiten' ? tab : null
  const setDialog = (d: 'faecher' | 'zeiten' | null) => setParams(d ? { tab: d } : {}, { replace: true })

  const visible = lessons.filter((l) => !settings.abWeeks || l.week === 'all' || l.week === week)
  const todayDay = isoDay(today)
  const nowStr = new Date().toTimeString().slice(0, 5)
  const showToday = !settings.abWeeks || week === thisWeek
  const { current } = currentLesson(lessonsOn(today, ctx), nowStr)
  const totalHours = subjects.reduce((s, x) => s + weeklyHours(lessons, x.id), 0)

  if (subjects.length === 0)
    return (
      <div>
        <PageHeader title="Stundenplan" />
        <Card>
          <EmptyState icon="book" title="Noch keine Fächer">
            Leg zuerst deine Fächer an – am schnellsten, indem du sie aus „Noten & Kurse“ übernimmst.
          </EmptyState>
          <div className="flex justify-center gap-2 pb-2">
            <ImportCoursesButton />
            <Button onClick={() => setDialog('faecher')}>Fächer selbst anlegen</Button>
          </div>
        </Card>
        {dialog === 'faecher' && <SubjectManager onClose={() => setDialog(null)} />}
      </div>
    )

  return (
    <div>
      <PageHeader
        title="Stundenplan"
        subtitle={
          <>
            KW {isoWeek(today)}
            {settings.abWeeks && ` · diese Woche ist eine ${thisWeek}-Woche`} · {totalHours.toLocaleString('de-DE')} Stunden pro Woche
          </>
        }
        actions={
          <>
            {settings.abWeeks && (
              <Tabs
                value={week}
                onChange={setWeek}
                tabs={[
                  { value: 'A', label: 'A-Woche' },
                  { value: 'B', label: 'B-Woche' },
                ]}
              />
            )}
            <Button icon="book" onClick={() => setDialog('faecher')}>
              Fächer
            </Button>
            <Button icon="clock" onClick={() => setDialog('zeiten')}>
              Zeiten & Ferien
            </Button>
          </>
        }
      />
      <div className="overflow-x-auto rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800/80 dark:bg-slate-900/70">
        <table className="w-full min-w-[38rem] table-fixed border-collapse text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="w-20 px-2 py-2 text-left font-medium">Stunde</th>
              {DAYS.map((d, i) => (
                <th key={d} className={cx('px-1 py-2 font-medium', showToday && todayDay === i + 1 && 'text-brand-600 dark:text-brand-400')}>
                  {d}
                  <span className="ml-1 font-normal text-slate-400">{formatShort(addDays(weekStart(today), i + (week !== thisWeek && settings.abWeeks ? 7 : 0)))}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.n} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-2 py-1 align-top">
                  <div className="font-semibold">{p.n}.</div>
                  <div className="tabular text-[10px] leading-tight text-slate-400">
                    {p.start}
                    <br />
                    {p.end}
                  </div>
                </td>
                {DAYS.map((_, di) => {
                  const day = di + 1
                  const covering = visible.find((l) => l.day === day && p.n > l.period && p.n < l.period + l.span)
                  if (covering) return null
                  const l = visible.find((x) => x.day === day && x.period === p.n)
                  const subj = l && subjects.find((s) => s.id === l.subjectId)
                  const isNow = showToday && l && current?.id === l.id
                  return (
                    <td key={day} rowSpan={l ? l.span : 1} className="p-0.5 align-top">
                      <button
                        onClick={() => setEdit({ day, period: p.n, lesson: l })}
                        className={cx(
                          'group flex h-full min-h-12 w-full flex-col items-start rounded-lg px-2 py-1.5 text-left transition',
                          l ? 'hover:brightness-95' : 'text-slate-300 hover:bg-slate-50 dark:text-slate-700 dark:hover:bg-slate-800/60',
                          isNow && 'ring-2 ring-brand-500',
                        )}
                        style={subj ? { background: `color-mix(in srgb, ${subj.color} 14%, transparent)`, minHeight: `${l!.span * 3.25}rem` } : undefined}
                      >
                        {subj ? (
                          <>
                            <span className="text-xs font-semibold" style={{ color: subj.color }}>
                              {subj.short || subj.name}
                            </span>
                            <span className="line-clamp-1 text-[11px] text-slate-600 dark:text-slate-300">{subj.name}</span>
                            {(l!.room || subj.room) && <span className="text-[10px] text-slate-500">{l!.room || subj.room}</span>}
                            {settings.abWeeks && l!.week !== 'all' && <span className="mt-auto text-[10px] text-slate-400">nur {l!.week}</span>}
                          </>
                        ) : (
                          <span className="m-auto text-lg opacity-0 transition group-hover:opacity-100">+</span>
                        )}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">Auf ein Feld klicken, um eine Stunde einzutragen oder zu ändern. Doppelstunden gehen über zwei Felder.</p>
      {edit && <LessonDialog {...edit} week={settings.abWeeks ? week : 'all'} onClose={() => setEdit(null)} />}
      {dialog === 'faecher' && <SubjectManager onClose={() => setDialog(null)} />}
      {dialog === 'zeiten' && <TimesManager onClose={() => setDialog(null)} />}
    </div>
  )
}

function LessonDialog({ day, period, lesson, week, onClose }: { day: number; period: number; lesson?: Lesson; week: WeekKind; onClose: () => void }) {
  const subjects = useSchule((s) => s.subjects)
  const periods = useSchule((s) => s.periods)
  const abWeeks = useSchule((s) => s.settings.abWeeks)
  const setLesson = useSchule((s) => s.setLesson)
  const removeLesson = useSchule((s) => s.removeLesson)
  const [f, setF] = useState({
    subjectId: lesson?.subjectId ?? subjects[0]?.id ?? '',
    span: lesson?.span ?? 1,
    room: lesson?.room ?? '',
    week: lesson?.week ?? (abWeeks ? 'all' : 'all'),
  })
  const canDouble = periods.some((p) => p.n === period + 1)
  const subj = subjects.find((s) => s.id === f.subjectId)
  return (
    <Modal
      open
      onClose={onClose}
      title={`${['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'][day - 1]}, ${period}. Stunde`}
      footer={
        <>
          {lesson && (
            <Button
              variant="ghost"
              icon="trash"
              onClick={() => {
                removeLesson(lesson.id)
                onClose()
              }}
            >
              Entfernen
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={!f.subjectId}
            onClick={() => {
              if (lesson) removeLesson(lesson.id)
              setLesson({ day, period, span: f.span, subjectId: f.subjectId, room: f.room, week: f.week as WeekKind })
              onClose()
            }}
          >
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Fach">
          <Select value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Raum">
            <TextInput value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} placeholder={subj?.room || 'z. B. A 104'} />
          </Field>
          {abWeeks && (
            <Field label="Woche">
              <Select value={f.week} onChange={(e) => setF({ ...f, week: e.target.value as WeekKind })}>
                <option value="all">jede Woche</option>
                <option value="A">nur A-Woche</option>
                <option value="B">nur B-Woche</option>
              </Select>
            </Field>
          )}
        </div>
        {canDouble && <Checkbox checked={f.span === 2} onChange={(v) => setF({ ...f, span: v ? 2 : 1 })} label={`Doppelstunde (${period}. und ${period + 1}. Stunde)`} />}
        {!lesson && week !== 'all' && <p className="text-xs text-slate-500">Tipp: „jede Woche“ trägt die Stunde in A- und B-Woche ein.</p>}
      </div>
    </Modal>
  )
}

export function ImportCoursesButton() {
  const courses = useStore((s) => s.courses)
  const subjects = useSchule((s) => s.subjects)
  const add = useSchule((s) => s.addSubject)
  const show = useToast((s) => s.show)
  const missing = courses.filter((c) => !subjects.some((s) => s.name.toLowerCase() === c.name.toLowerCase()))
  if (missing.length === 0) return null
  return (
    <Button
      variant="primary"
      icon="download"
      onClick={() => {
        for (const c of missing) add({ name: c.name, short: c.short, color: c.color, kind: c.type, abiSubjectId: c.subjectId })
        show(`${missing.length} Fächer übernommen`)
      }}
    >
      {missing.length} Fächer aus „Noten & Kurse“ übernehmen
    </Button>
  )
}

export function SubjectManager({ onClose }: { onClose: () => void }) {
  const subjects = useSchule((s) => s.subjects)
  const lessons = useSchule((s) => s.lessons)
  const add = useSchule((s) => s.addSubject)
  const update = useSchule((s) => s.updateSubject)
  const remove = useSchule((s) => s.removeSubject)
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  return (
    <Modal open onClose={onClose} title="Fächer" wide footer={<Button variant="primary" onClick={onClose}>Fertig</Button>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <ImportCoursesButton />
      </div>
      <ul className="space-y-2">
        {subjects.map((s) => (
          <li key={s.id} className="grid grid-cols-[2rem_1fr_4rem] items-center gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[2rem_1fr_4rem_7rem_4.5rem_6rem_auto] dark:bg-slate-800/50">
            <SwatchPicker value={s.color} onChange={(c) => update(s.id, { color: c })} />
            <TextInput value={s.name} onChange={(e) => update(s.id, { name: e.target.value })} className="h-8" />
            <TextInput value={s.short} onChange={(e) => update(s.id, { short: e.target.value })} className="h-8" title="Kürzel" placeholder="Kürzel" />
            <TextInput value={s.teacher} onChange={(e) => update(s.id, { teacher: e.target.value })} className="h-8" placeholder="Lehrkraft" />
            <TextInput value={s.room} onChange={(e) => update(s.id, { room: e.target.value })} className="h-8" placeholder="Raum" />
            <Select value={s.kind} onChange={(e) => update(s.id, { kind: e.target.value as typeof s.kind })} className="h-8">
              <option value="LK">LK</option>
              <option value="GK">GK</option>
              <option value="AG">AG</option>
              <option value="sonst">sonst.</option>
            </Select>
            <div className="flex items-center justify-end gap-1">
              <span className="text-[11px] text-slate-500">{weeklyHours(lessons, s.id).toLocaleString('de-DE')} h</span>
              {confirm === s.id ? (
                <Button size="sm" variant="danger" onClick={() => remove(s.id)}>
                  Löschen
                </Button>
              ) : (
                <IconButton icon="trash" label="Fach löschen" onClick={() => setConfirm(s.id)} />
              )}
            </div>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          add({ name: name.trim(), color: colorForIndex(subjects.length) })
          setName('')
        }}
      >
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Neues Fach, z. B. Sport" />
        <Button type="submit" icon="plus" disabled={!name.trim()}>
          Hinzufügen
        </Button>
      </form>
      {confirm && <p className="mt-2 text-xs text-rose-600">Beim Löschen verschwinden auch die Stunden dieses Fachs aus dem Stundenplan.</p>}
    </Modal>
  )
}

function TimesManager({ onClose }: { onClose: () => void }) {
  const periods = useSchule((s) => s.periods)
  const setPeriods = useSchule((s) => s.setPeriods)
  const settings = useSchule((s) => s.settings)
  const setSettings = useSchule((s) => s.setSettings)
  const holidays = useSchule((s) => s.holidays)
  const addHoliday = useSchule((s) => s.addHoliday)
  const removeHoliday = useSchule((s) => s.removeHoliday)
  const [h, setH] = useState({ label: 'Beweglicher Ferientag', from: '', to: '' })
  const today = todayISO()
  const cur = weekType(today, settings)
  return (
    <Modal open onClose={onClose} title="Zeiten, A/B-Wochen & Ferien" wide footer={<Button variant="primary" onClick={onClose}>Fertig</Button>}>
      <h4 className="mb-2 text-sm font-semibold">Stundenzeiten</h4>
      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 min-[480px]:grid-cols-2 lg:grid-cols-3">
        {periods.map((p, i) => (
          <div key={p.n} className="flex items-center gap-1.5 text-sm">
            <span className="w-6 text-right font-medium">{p.n}.</span>
            <TextInput type="time" value={p.start} onChange={(e) => setPeriods(periods.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} className="h-8 w-24 px-1.5" />
            <span className="text-slate-400">–</span>
            <TextInput type="time" value={p.end} onChange={(e) => setPeriods(periods.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} className="h-8 w-24 px-1.5" />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          icon="plus"
          onClick={() => {
            const last = periods[periods.length - 1]
            const end = last ? last.end : '08:00'
            const [hh, mm] = end.split(':').map(Number)
            const s = hh * 60 + mm + 5
            const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
            setPeriods([...periods, { n: (last?.n ?? 0) + 1, start: fmt(s), end: fmt(s + 45) }])
          }}
        >
          Stunde
        </Button>
        {periods.length > 1 && (
          <Button size="sm" variant="ghost" icon="minus" onClick={() => setPeriods(periods.slice(0, -1))}>
            letzte entfernen
          </Button>
        )}
      </div>

      <h4 className="mt-6 mb-2 text-sm font-semibold">A/B-Wochen</h4>
      <Checkbox checked={settings.abWeeks} onChange={(v) => setSettings({ abWeeks: v })} label="Meine Schule hat A- und B-Wochen" />
      {settings.abWeeks && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span>
            Diese Woche ist laut Kompass eine <Badge tone="brand">{cur}-Woche</Badge>
          </span>
          <Button size="sm" onClick={() => setSettings({ aWeekRef: cur === 'A' ? addDays(weekStart(today), 7) : weekStart(today) })}>
            Stimmt nicht – tauschen
          </Button>
        </div>
      )}

      <h4 className="mt-6 mb-2 text-sm font-semibold">Entschuldigungen</h4>
      <div className="flex items-center gap-2 text-sm">
        Frist: innerhalb von
        <TextInput
          type="number"
          min={1}
          max={30}
          value={settings.excuseDays}
          onChange={(e) => setSettings({ excuseDays: Math.max(1, Number(e.target.value) || 1) })}
          className="h-8 w-16"
        />
        Tagen nach der Rückkehr
      </div>
      <p className="mt-1 text-xs text-slate-500">Die genaue Frist steht in eurer Schulordnung – trag sie hier ein, dann erinnert dich Kompass rechtzeitig.</p>

      <h4 className="mt-6 mb-2 text-sm font-semibold">Ferien & freie Tage</h4>
      <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {holidays.map((x) => (
          <li key={x.id} className={cx('flex items-center gap-2 py-1.5', x.to < today && 'text-slate-400')}>
            <span className="flex-1">{x.label}</span>
            <span className="tabular text-xs">
              {formatShort(x.from)}
              {x.to !== x.from && `–${formatShort(x.to)}`}
            </span>
            <IconButton icon="trash" label="Entfernen" onClick={() => removeHoliday(x.id)} />
          </li>
        ))}
      </ul>
      <form
        className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_9rem_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          if (!h.from) return
          addHoliday({ label: h.label || 'Frei', from: h.from, to: h.to && h.to >= h.from ? h.to : h.from })
          setH({ ...h, from: '', to: '' })
        }}
      >
        <TextInput value={h.label} onChange={(e) => setH({ ...h, label: e.target.value })} />
        <TextInput type="date" value={h.from} onChange={(e) => setH({ ...h, from: e.target.value })} />
        <TextInput type="date" value={h.to} onChange={(e) => setH({ ...h, to: e.target.value })} title="bis (optional)" />
        <Button type="submit" icon="plus" disabled={!h.from}>
          Hinzufügen
        </Button>
      </form>
      <p className="mt-1 text-xs text-slate-500">Vorgabe: Ferien und Feiertage NRW laut Ferienordnung. Bewegliche Ferientage legt jede Schule selbst fest.</p>
    </Modal>
  )
}
