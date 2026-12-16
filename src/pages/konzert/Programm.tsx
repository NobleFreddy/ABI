/** Programm & Ablaufplan: Nummern per Drag & Drop sortieren, Zeiten werden automatisch berechnet. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ACT_KINDS, ACT_STATUS, useKonzert, type Act, type ActKind, type ActStatus } from '../../store/konzert'
import { useStufe } from '../../store/stufe'
import { runOfShow } from '../../lib/konzert'
import { formatDate } from '../../lib/dates'
import { AvatarStack, PeoplePicker } from '../../components/kit'
import { Icon } from '../../components/Icon'
import { Badge, Button, Card, EmptyState, Field, IconButton, Modal, PageHeader, Select, TextArea, TextInput, cx } from '../../components/ui'

const STATUS_STYLE: Record<ActStatus, string> = {
  idee: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  probe: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  fertig: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
}
const NEXT_STATUS: Record<ActStatus, ActStatus> = { idee: 'probe', probe: 'fertig', fertig: 'idee' }

export function KonzertProgramm() {
  const info = useKonzert((s) => s.info)
  const acts = useKonzert((s) => s.acts)
  const addAct = useKonzert((s) => s.addAct)
  const updateAct = useKonzert((s) => s.updateAct)
  const moveAct = useKonzert((s) => s.moveAct)
  const [params, setParams] = useSearchParams()
  const [title, setTitle] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const editId = params.get('act')
  const setEdit = (id: string | null) => {
    const p = new URLSearchParams(params)
    if (id) p.set('act', id)
    else p.delete('act')
    setParams(p, { replace: true })
  }
  const run = runOfShow(acts, info.startTime)
  const tooLong = run.totalMin > 150

  return (
    <div>
      <PageHeader
        title="Programm & Ablauf"
        subtitle={`${acts.length} Programmpunkte · Beginn ${info.startTime} Uhr${info.date ? ` am ${formatDate(info.date)}` : ''}`}
        actions={
          <Button size="sm" icon="printer" onClick={() => window.print()} className="no-print">
            Drucken
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Num label="Spielzeit" value={`${run.playMin} min`} />
        <Num label="Umbauten & Pausen" value={`${run.changeoverMin} min`} />
        <Num label="Gesamt" value={`${Math.floor(run.totalMin / 60)} h ${run.totalMin % 60} min`} warn={tooLong} />
        <Num label="Ende ca." value={`${run.endTime} Uhr`} />
      </div>
      {tooLong && <p className="mb-4 text-sm text-amber-600">Über 2,5 Stunden – plane eine Pause ein oder kürze das Programm.</p>}

      <form
        className="no-print mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          const id = addAct({ title: title.trim() })
          setTitle('')
          setEdit(id)
        }}
      >
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Neue Nummer, z. B. „Bohemian Rhapsody – Band“" />
        <Button type="submit" variant="primary" icon="plus" disabled={!title.trim()}>
          Hinzufügen
        </Button>
        <Button
          type="button"
          onClick={() => addAct({ title: 'Pause', kind: 'pause', durationMin: 15, changeoverMin: 0, status: 'fertig' })}
        >
          + Pause
        </Button>
      </form>

      {acts.length === 0 ? (
        <Card>
          <EmptyState icon="music" title="Noch keine Programmpunkte">
            Leg Nummern an – Band, Chor, Tanz, Sketch, Moderation. Danach kannst du sie per Ziehen sortieren, Mitwirkende zuordnen und
            Proben planen.
          </EmptyState>
        </Card>
      ) : (
        <Card bodyClass="p-1.5">
          <ol>
            {run.items.map((it, i) => {
              const a = it.act
              return (
                <li
                  key={a.id}
                  draggable
                  onDragStart={() => setDragId(a.id)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setOverIdx(i)
                  }}
                  onDragEnd={() => {
                    setDragId(null)
                    setOverIdx(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragId) moveAct(dragId, i)
                    setDragId(null)
                    setOverIdx(null)
                  }}
                  className={cx(
                    'group flex items-center gap-3 rounded-xl px-2 py-2.5 transition',
                    dragId === a.id && 'opacity-40',
                    overIdx === i && dragId && dragId !== a.id && 'bg-brand-50 dark:bg-brand-900/20',
                    a.kind === 'pause' && 'bg-slate-50 dark:bg-slate-800/40',
                  )}
                >
                  <span className="no-print cursor-grab text-slate-300 group-hover:text-slate-500" title="Ziehen zum Sortieren">
                    <Icon name="grip" className="size-4" />
                  </span>
                  <span className="tabular w-11 shrink-0 text-sm font-medium">{it.start}</span>
                  <button onClick={() => setEdit(a.id)} className="min-w-0 flex-1 text-left">
                    <div className="truncate font-medium">{a.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>{ACT_KINDS[a.kind]}</span>
                      {a.tech && <span className="truncate">· {a.tech}</span>}
                    </div>
                  </button>
                  <span className="hidden sm:block">{a.kind !== 'pause' && <AvatarStack ids={a.performers} max={4} />}</span>
                  <span className="tabular w-16 text-right text-xs text-slate-500">
                    {a.durationMin} min
                    {a.changeoverMin > 0 && i < acts.length - 1 && <div className="text-[10px] text-slate-400">+{a.changeoverMin} Umbau</div>}
                  </span>
                  <button
                    onClick={() => updateAct(a.id, { status: NEXT_STATUS[a.status] })}
                    title="Klicken: Status weiterschalten"
                    className={cx('w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-medium', STATUS_STYLE[a.status])}
                  >
                    {ACT_STATUS[a.status]}
                  </button>
                  <span className="no-print flex flex-col">
                    <IconButton icon="chevronUp" label="Nach oben" className="size-5" disabled={i === 0} onClick={() => moveAct(a.id, i - 1)} />
                    <IconButton icon="chevronDown" label="Nach unten" className="size-5" disabled={i === acts.length - 1} onClick={() => moveAct(a.id, i + 1)} />
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="flex justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">
            <span>Ende ca. {run.endTime} Uhr</span>
            <span className="no-print">Status per Klick: Idee → In Probe → Bühnenreif</span>
          </div>
        </Card>
      )}

      {editId && acts.some((a) => a.id === editId) && <ActEditor id={editId} onClose={() => setEdit(null)} />}
    </div>
  )
}

function Num({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-white px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/70">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={cx('tabular text-lg font-semibold', warn && 'text-amber-600')}>{value}</div>
    </div>
  )
}

function ActEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useKonzert((s) => s.acts.find((x) => x.id === id)) as Act
  const update = useKonzert((s) => s.updateAct)
  const remove = useKonzert((s) => s.removeAct)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const people = useStufe((s) => s.people)
  const [confirm, setConfirm] = useState(false)
  const [num, setNum] = useState({ d: String(a.durationMin), c: String(a.changeoverMin) })
  useEffect(() => setNum({ d: String(a.durationMin), c: String(a.changeoverMin) }), [a.durationMin, a.changeoverMin])
  const rehearsed = rehearsals.filter((r) => r.actIds.includes(id)).length

  return (
    <Modal
      open
      onClose={onClose}
      title="Programmpunkt"
      wide
      footer={
        <>
          {confirm ? (
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                remove(id)
                onClose()
              }}
            >
              Wirklich löschen
            </Button>
          ) : (
            <Button variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
              Löschen
            </Button>
          )}
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput value={a.title} onChange={(e) => update(id, { title: e.target.value })} className="text-base font-medium" />
        </div>
        <Field label="Art">
          <Select value={a.kind} onChange={(e) => update(id, { kind: e.target.value as ActKind })}>
            {(Object.keys(ACT_KINDS) as ActKind[]).map((k) => (
              <option key={k} value={k}>
                {ACT_KINDS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={a.status} onChange={(e) => update(id, { status: e.target.value as ActStatus })}>
            {(Object.keys(ACT_STATUS) as ActStatus[]).map((k) => (
              <option key={k} value={k}>
                {ACT_STATUS[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dauer (min)">
          <TextInput
            inputMode="numeric"
            value={num.d}
            onChange={(e) => setNum({ ...num, d: e.target.value })}
            onBlur={() => update(id, { durationMin: Math.max(0, Number(num.d.replace(',', '.')) || 0) })}
          />
        </Field>
        <Field label="Umbau danach (min)">
          <TextInput
            inputMode="numeric"
            value={num.c}
            onChange={(e) => setNum({ ...num, c: e.target.value })}
            onBlur={() => update(id, { changeoverMin: Math.max(0, Number(num.c.replace(',', '.')) || 0) })}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Technikbedarf">
            <TextInput value={a.tech} onChange={(e) => update(id, { tech: e.target.value })} placeholder="z. B. 3 Gesangsmikros, Keyboard-Ständer, Beamer" />
          </Field>
        </div>
      </div>
      {a.kind !== 'pause' && (
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>Mitwirkende ({a.performers.length})</span>
            {rehearsed > 0 && <Badge>{rehearsed}× geprobt</Badge>}
          </div>
          <PeoplePicker value={a.performers} onChange={(ids) => update(id, { performers: ids })} />
          {a.performers.length > 0 && (
            <p className="mt-1 text-[11px] text-slate-500">{a.performers.map((p) => people.find((x) => x.id === p)?.name).filter(Boolean).join(', ')}</p>
          )}
        </div>
      )}
      <div className="mt-4">
        <Field label="Notizen (Songtext-Link, Ansage, Bühnenbild …)">
          <TextArea value={a.notes} onChange={(e) => update(id, { notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}
