/** Proben: Termine (auch wöchentlich), Anwesenheit mit einem Klick, Protokoll, Auswertung. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ATTENDANCE, useKonzert, type Attendance, type Rehearsal } from '../../store/konzert'
import { useStufe } from '../../store/stufe'
import { useAgenda, findConflicts } from '../../store/agenda'
import { actRisks, attendanceByPerson, invitedPeople } from '../../lib/konzert'
import { addDays, formatDate, formatDay, todayISO } from '../../lib/dates'
import { PeoplePicker, useToast } from '../../components/kit'
import { RSVP_LABEL, RsvpSummary, useRsvps } from '../../components/Rueckmeldungen'
import { Badge, Button, Callout, Card, Checkbox, EmptyState, Field, Modal, PageHeader, Tabs, TextArea, TextInput, cx } from '../../components/ui'

const ATT_STYLE: Record<Attendance, string> = {
  present: 'bg-emerald-500 text-white',
  late: 'bg-amber-400 text-white',
  excused: 'bg-sky-500 text-white',
  absent: 'bg-rose-500 text-white',
}

export function KonzertProben() {
  const rehearsals = useKonzert((s) => s.rehearsals)
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const tab = (params.get('tab') as 'proben' | 'auswertung') || 'proben'
  const selId = params.get('id')
  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    setParams(p, { replace: true })
  }
  const today = todayISO()
  const sorted = [...rehearsals].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const upcoming = sorted.filter((r) => r.date >= today)
  const past = sorted.filter((r) => r.date < today).reverse()
  const selected = rehearsals.find((r) => r.id === selId) ?? null

  return (
    <div>
      <PageHeader
        title="Proben"
        subtitle="Termine planen, Anwesenheit mit einem Klick erfassen und sehen, wo es hakt."
        actions={
          <>
            <Tabs
              value={tab}
              onChange={(v) => set('tab', v === 'proben' ? null : v)}
              tabs={[
                { value: 'proben', label: 'Proben' },
                { value: 'auswertung', label: 'Auswertung' },
              ]}
            />
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
              Probe planen
            </Button>
          </>
        }
      />
      {tab === 'auswertung' ? (
        <Auswertung />
      ) : rehearsals.length === 0 ? (
        <Card>
          <EmptyState icon="mic" title="Noch keine Proben geplant">
            Plan die erste Probe – auch als wöchentliche Serie. Tipp: Mit Strg + K und „Probe Fr 17 Uhr @Aula“ geht es noch schneller.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-2">
            <RehearsalList title="Anstehend" list={upcoming} selId={selId} onSelect={(id) => set('id', id)} />
            <RehearsalList title="Vergangen" list={past} selId={selId} onSelect={(id) => set('id', id)} />
          </div>
          <div className="lg:col-span-3">
            {selected ? (
              <ScrollIntoViewOnMobile key={selected.id}>
                <RehearsalDetail r={selected} onDeleted={() => set('id', null)} />
              </ScrollIntoViewOnMobile>
            ) : (
              <Card>
                <EmptyState icon="users" title="Probe auswählen">
                  Links eine Probe anklicken, um Anwesenheit und Protokoll zu bearbeiten.
                </EmptyState>
              </Card>
            )}
          </div>
        </div>
      )}
      {creating && (
        <NewRehearsal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false)
            set('id', id)
          }}
        />
      )}
    </div>
  )
}

/** Auf dem Handy steht das Detail unter der Liste – beim Auswählen dorthin scrollen. */
function ScrollIntoViewOnMobile({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.innerWidth < 1024) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])
  return (
    <div ref={ref} className="scroll-mt-16">
      {children}
    </div>
  )
}

function RehearsalList({ title, list, selId, onSelect }: { title: string; list: Rehearsal[]; selId: string | null; onSelect: (id: string) => void }) {
  const acts = useKonzert((s) => s.acts)
  if (list.length === 0) return null
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
        {title} <span className="font-normal text-slate-400">{list.length}</span>
      </h2>
      <ul className="space-y-1.5">
        {list.map((r) => {
          const invited = invitedPeople(r, acts)
          const rec = Object.values(r.attendance)
          const here = rec.filter((a) => a === 'present' || a === 'late').length
          return (
            <li key={r.id}>
              <button
                onClick={() => onSelect(r.id)}
                className={cx(
                  'w-full rounded-xl border px-3 py-2.5 text-left transition',
                  r.id === selId
                    ? 'border-slate-900 bg-white dark:border-white dark:bg-slate-900'
                    : 'border-slate-200/70 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{r.title}</span>
                  <span className="tabular text-xs text-slate-500">{rec.length ? `${here}/${invited.length || rec.length} da` : 'offen'}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {formatDay(r.date)} · {r.start}
                  {r.end && `–${r.end}`}
                  {r.location && ` · ${r.location}`}
                </div>
                {r.actIds.length > 0 && (
                  <div className="mt-1 truncate text-[11px] text-slate-400">
                    {r.actIds
                      .map((id) => acts.find((a) => a.id === id)?.title)
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ActChooser({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const acts = useKonzert((s) => s.acts).filter((a) => a.kind !== 'pause')
  if (acts.length === 0) return <p className="text-sm text-slate-500">Noch keine Programmpunkte angelegt.</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {acts.map((a) => {
        const on = value.includes(a.id)
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== a.id) : [...value, a.id])}
            className={cx(
              'rounded-full px-3 py-1 text-xs font-medium transition',
              on
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300',
            )}
          >
            {a.title}
          </button>
        )
      })}
    </div>
  )
}

function NewRehearsal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const add = useKonzert((s) => s.addRehearsal)
  const show = useToast((s) => s.show)
  const [f, setF] = useState({
    title: 'Probe',
    date: todayISO(),
    start: '17:00',
    end: '19:00',
    location: '',
    actIds: [] as string[],
    personIds: [] as string[],
  })
  const [repeat, setRepeat] = useState(false)
  const [until, setUntil] = useState(addDays(todayISO(), 56))
  const dates: string[] = []
  if (repeat) for (let d = f.date; d <= until && dates.length < 40; d = addDays(d, 7)) dates.push(d)
  else dates.push(f.date)

  return (
    <Modal
      open
      onClose={onClose}
      title="Probe planen"
      wide
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={!f.date}
            onClick={() => {
              let first = ''
              for (const d of dates) {
                const id = add({ ...f, date: d })
                first ||= id
              }
              show(dates.length > 1 ? `${dates.length} Proben angelegt` : 'Probe angelegt')
              onCreated(first)
            }}
          >
            {dates.length > 1 ? `${dates.length} Proben anlegen` : 'Anlegen'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Titel">
            <TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Ort">
            <TextInput value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="z. B. Aula, Musikraum" />
          </Field>
        </div>
        <Field label="Datum">
          <TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="Von">
          <TextInput type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </Field>
        <Field label="Bis">
          <TextInput type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Checkbox checked={repeat} onChange={setRepeat} label="Wöchentlich wiederholen bis" />
        <div className="w-44">
          <TextInput type="date" value={until} disabled={!repeat} onChange={(e) => setUntil(e.target.value)} />
        </div>
        {repeat && <span className="text-xs text-slate-500">{dates.length} Termine</span>}
      </div>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">Welche Nummern werden geprobt?</div>
        <ActChooser value={f.actIds} onChange={(ids) => setF({ ...f, actIds: ids })} />
        <p className="mt-1 text-[11px] text-slate-500">Die Mitwirkenden dieser Nummern sind automatisch eingeladen.</p>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">Weitere Personen (z. B. Technik)</div>
        <PeoplePicker value={f.personIds} onChange={(ids) => setF({ ...f, personIds: ids })} />
      </div>
    </Modal>
  )
}

function RehearsalDetail({ r, onDeleted }: { r: Rehearsal; onDeleted: () => void }) {
  const acts = useKonzert((s) => s.acts)
  const update = useKonzert((s) => s.updateRehearsal)
  const setAtt = useKonzert((s) => s.setAttendance)
  const remove = useKonzert((s) => s.removeRehearsal)
  const people = useStufe((s) => s.people)
  const agenda = useAgenda(false)
  const [showAll, setShowAll] = useState(false)
  const [editPeople, setEditPeople] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const invited = invitedPeople(r, acts)
  const rsvps = useRsvps(r.id)
  const roster = useMemo(() => {
    const ids = new Set(showAll ? people.map((p) => p.id) : [...invited, ...Object.keys(r.attendance)])
    return people.filter((p) => ids.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'de'))
  }, [showAll, people, invited, r.attendance])
  const conflict = findConflicts(agenda).find((c) => c.item.refId === r.id)
  const counts = (Object.keys(ATTENDANCE) as Attendance[]).map((k) => [k, Object.values(r.attendance).filter((a) => a === k).length] as const)

  return (
    <Card
      title={`${r.title} · ${formatDate(r.date)}`}
      icon="mic"
      action={
        confirm ? (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              remove(r.id)
              onDeleted()
            }}
          >
            Wirklich löschen
          </Button>
        ) : (
          <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
            Löschen
          </Button>
        )
      }
    >
      {conflict && (
        <div className="mb-3">
          <Callout tone="amber" icon="alert">
            An diesem Tag ist {conflict.exam.title}.
          </Callout>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Datum">
          <TextInput type="date" value={r.date} onChange={(e) => e.target.value && update(r.id, { date: e.target.value })} />
        </Field>
        <Field label="Von">
          <TextInput type="time" value={r.start} onChange={(e) => update(r.id, { start: e.target.value })} />
        </Field>
        <Field label="Bis">
          <TextInput type="time" value={r.end} onChange={(e) => update(r.id, { end: e.target.value })} />
        </Field>
        <Field label="Ort">
          <TextInput value={r.location} onChange={(e) => update(r.id, { location: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">Geprobte Nummern</div>
        <ActChooser value={r.actIds} onChange={(ids) => update(r.id, { actIds: ids })} />
      </div>

      <RsvpSummary rehearsalId={r.id} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Anwesenheit</h3>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {counts.map(([k, n]) => (
            <Badge key={k} tone={k === 'present' ? 'green' : k === 'late' ? 'amber' : k === 'excused' ? 'blue' : 'red'}>
              {ATTENDANCE[k].label}: {n}
            </Badge>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => roster.forEach((p) => !r.attendance[p.id] && setAtt(r.id, p.id, 'present'))}>
          Rest als anwesend
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditPeople(!editPeople)}>
          {editPeople ? 'Fertig' : 'Eingeladene bearbeiten'}
        </Button>
        <Checkbox checked={showAll} onChange={setShowAll} label={<span className="text-xs">ganze Stufe zeigen</span>} />
      </div>
      {editPeople && (
        <div className="mt-2">
          <PeoplePicker value={r.personIds} onChange={(ids) => update(r.id, { personIds: ids })} />
        </div>
      )}
      {roster.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          Niemand eingeladen – wähle Nummern mit Mitwirkenden, bearbeite die Eingeladenen oder zeig die ganze Stufe.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {roster.map((p) => {
            const cur = r.attendance[p.id]
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-1.5">
                <span className="min-w-28 flex-1 text-sm">
                  {p.name}
                  {!invited.includes(p.id) && <span className="ml-1 text-[11px] text-slate-400">(nicht eingeladen)</span>}
                  {rsvps.byPerson.get(p.id) && (
                    <Badge tone={RSVP_LABEL[rsvps.byPerson.get(p.id)!.status].tone} className="ml-1.5">
                      {RSVP_LABEL[rsvps.byPerson.get(p.id)!.status].label}
                    </Badge>
                  )}
                </span>
                <div className="flex gap-1">
                  {(Object.keys(ATTENDANCE) as Attendance[]).map((k) => (
                    <button
                      key={k}
                      onClick={() => setAtt(r.id, p.id, cur === k ? null : k)}
                      className={cx(
                        'rounded-md px-2 py-1 text-[11px] font-medium transition',
                        cur === k ? ATT_STYLE[k] : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700',
                      )}
                    >
                      {ATTENDANCE[k].label}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-5">
        <Field label="Probenprotokoll">
          <TextArea
            value={r.notes}
            onChange={(e) => update(r.id, { notes: e.target.value })}
            placeholder="Was lief gut? Was muss bis zur nächsten Probe passieren?"
          />
        </Field>
      </div>
    </Card>
  )
}

function Auswertung() {
  const rehearsals = useKonzert((s) => s.rehearsals)
  const acts = useKonzert((s) => s.acts)
  const people = useStufe((s) => s.people)
  const stats = [...attendanceByPerson(rehearsals).values()].sort((a, b) => (a.rate ?? 1) - (b.rate ?? 1))
  const risks = actRisks(acts, rehearsals)
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? '(gelöscht)'
  if (stats.length === 0)
    return (
      <Card>
        <EmptyState icon="users" title="Noch keine Anwesenheit erfasst">
          Sobald du bei Proben Anwesenheit einträgst, siehst du hier Quoten pro Person und Warnungen pro Nummer.
        </EmptyState>
      </Card>
    )
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card title="Pro Person" icon="users" className="lg:col-span-3" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs text-slate-500 dark:border-slate-800">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-2 py-2 font-medium">Quote</th>
                <th className="px-2 py-2 text-right font-medium">da</th>
                <th className="px-2 py-2 text-right font-medium">spät</th>
                <th className="px-2 py-2 text-right font-medium">ent.</th>
                <th className="px-4 py-2 text-right font-medium">fehlt</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {stats.map((s) => (
                <tr key={s.personId} className="border-b border-slate-50 last:border-0 dark:border-slate-800/60">
                  <td className="px-4 py-1.5">{name(s.personId)}</td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={cx('h-full rounded-full', (s.rate ?? 0) < 0.6 ? 'bg-rose-500' : (s.rate ?? 0) < 0.8 ? 'bg-amber-400' : 'bg-emerald-500')}
                          style={{
                            width: `${Math.round((s.rate ?? 0) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-xs">{Math.round((s.rate ?? 0) * 100)} %</span>
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-right">{s.present}</td>
                  <td className="px-2 py-1.5 text-right">{s.late}</td>
                  <td className="px-2 py-1.5 text-right">{s.excused}</td>
                  <td className="px-4 py-1.5 text-right">{s.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="space-y-3 lg:col-span-2">
        <h2 className="text-sm font-semibold">Gefährdete Nummern</h2>
        {risks.length === 0 ? (
          <Callout tone="green" icon="check">
            Bei keiner Nummer fehlen Mitwirkende auffällig oft.
          </Callout>
        ) : (
          risks.map((r) => (
            <Callout key={r.act.id} tone="amber" icon="alert">
              <strong>{r.act.title}</strong> ({r.rehearsed}× geprobt): {r.missing.map((m) => `${name(m.personId)} fehlte ${m.missed} von ${m.of}`).join(', ')}
            </Callout>
          ))
        )}
        <p className="text-xs text-slate-500">
          Quote = (anwesend + verspätet) ÷ erfasste Proben. Warnung, wenn jemand bei einer Nummer mindestens 2× oder bei mehr als der Hälfte der Proben fehlte.
        </p>
      </div>
    </div>
  )
}
