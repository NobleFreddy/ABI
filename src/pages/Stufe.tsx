/** Stufenliste: alle Personen mit Standard- und eigenen Feldern, Tags, Anwesenheit. */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  FIELD_SUGGESTIONS,
  TAG_SUGGESTIONS,
  useStufe,
  type CustomField,
  type FieldType,
  type FieldValue,
  type Person,
} from '../store/stufe'
import { useKonzert } from '../store/konzert'
import { useCore } from '../store/core'
import { attendanceByPerson } from '../lib/konzert'
import { formatShort } from '../lib/dates'
import { useToast } from '../components/kit'
import { Badge, Button, Card, EmptyState, Field, IconButton, Modal, PageHeader, Select, TextArea, TextInput, cx } from '../components/ui'

const TYPE_LABEL: Record<FieldType, string> = { text: 'Text', number: 'Zahl', checkbox: 'Ja/Nein', select: 'Auswahl', date: 'Datum' }

export function Stufe() {
  const people = useStufe((s) => s.people)
  const fields = useStufe((s) => s.fields)
  const addPerson = useStufe((s) => s.addPerson)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [bulk, setBulk] = useState(false)
  const [fieldMgr, setFieldMgr] = useState(false)
  const openId = params.get('person')
  const setOpenId = (id: string | null) => {
    const p = new URLSearchParams(params)
    if (id) p.set('person', id)
    else p.delete('person')
    setParams(p, { replace: true })
  }

  const att = useMemo(() => attendanceByPerson(rehearsals), [rehearsals])
  const tags = useMemo(() => [...new Set(people.flatMap((p) => p.tags))].sort(), [people])
  const list = useMemo(
    () =>
      people
        .filter((p) => !tag || p.tags.includes(tag))
        .filter((p) => {
          if (!q) return true
          const hay = [p.name, p.instrument, p.contact, p.notes, ...p.tags, ...Object.values(p.fields).map(String)].join(' ').toLowerCase()
          return hay.includes(q.toLowerCase())
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'de')),
    [people, q, tag],
  )

  return (
    <div>
      <PageHeader
        title="Stufenliste"
        subtitle="Alle aus deiner Stufe – mit eigenen Feldern pro Person. Die Liste nutzt das Abikonzert für Mitwirkende, Proben, Aufgaben und Tickets."
        actions={
          <>
            <Button size="sm" icon="list" onClick={() => setBulk(true)}>
              Liste einfügen
            </Button>
            <Button size="sm" icon="layers" onClick={() => setFieldMgr(true)}>
              Felder ({fields.length})
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!newName.trim()) return
            addPerson(newName)
            setNewName('')
          }}
        >
          <TextInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name hinzufügen …" className="w-56" />
          <Button type="submit" variant="primary" icon="plus" disabled={!newName.trim()}>
            Hinzufügen
          </Button>
        </form>
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen …" className="ml-auto w-48" />
      </div>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <TagChip active={tag == null} onClick={() => setTag(null)}>
            Alle ({people.length})
          </TagChip>
          {tags.map((t) => (
            <TagChip key={t} active={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              {t} ({people.filter((p) => p.tags.includes(t)).length})
            </TagChip>
          ))}
        </div>
      )}

      {people.length === 0 ? (
        <Card>
          <EmptyState icon="users" title="Noch niemand in der Liste">
            Füge Namen einzeln hinzu oder kopiere eine ganze Liste auf einmal hinein („Liste einfügen“, ein Name pro Zeile). Die
            Daten bleiben nur auf deinem Gerät.
          </EmptyState>
        </Card>
      ) : (
        <Card bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs text-slate-500 dark:border-slate-800">
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-2 py-2.5 font-medium">Tags</th>
                  <th className="px-2 py-2.5 font-medium">Instrument / Talent</th>
                  {fields.map((f) => (
                    <th key={f.id} className="px-2 py-2.5 font-medium whitespace-nowrap">
                      {f.name}
                    </th>
                  ))}
                  <th className="px-2 py-2.5 text-right font-medium">Proben</th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const a = att.get(p.id)
                  return (
                    <tr key={p.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 dark:border-slate-800/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-1.5">
                        <button onClick={() => setOpenId(p.id)} className="font-medium hover:underline">
                          {p.name}
                        </button>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {p.tags.map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <InlineText value={p.instrument} onSave={(v) => useStufe.getState().updatePerson(p.id, { instrument: v })} />
                      </td>
                      {fields.map((f) => (
                        <td key={f.id} className="px-2 py-1.5">
                          <FieldInput field={f} value={p.fields[f.id] ?? null} onChange={(v) => useStufe.getState().setFieldValue(p.id, f.id, v)} compact />
                        </td>
                      ))}
                      <td className="tabular px-2 py-1.5 text-right text-xs">
                        {a?.rate != null ? (
                          <span className={cx(a.rate < 0.6 ? 'text-rose-600' : a.rate < 0.8 ? 'text-amber-600' : 'text-emerald-600')}>
                            {Math.round(a.rate * 100)} %
                          </span>
                        ) : (
                          <span className="text-slate-400">–</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500 dark:border-slate-800">
            {list.length} von {people.length} Personen
          </div>
        </Card>
      )}

      {bulk && <BulkAdd onClose={() => setBulk(false)} />}
      {fieldMgr && <FieldManager onClose={() => setFieldMgr(false)} />}
      {openId && people.some((p) => p.id === openId) && <PersonDialog id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

function TagChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'rounded-full px-3 py-1 text-xs font-medium transition',
        active ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700',
      )}
    >
      {children}
    </button>
  )
}

function InlineText({ value, onSave, placeholder = '–' }: { value: string; onSave: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <input
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="h-8 w-full min-w-24 rounded-md bg-transparent px-1.5 text-sm outline-none hover:bg-slate-100 focus:bg-white focus:ring-2 focus:ring-brand-500/20 dark:hover:bg-slate-800 dark:focus:bg-slate-900"
    />
  )
}

export function FieldInput({
  field,
  value,
  onChange,
  compact,
}: {
  field: CustomField
  value: FieldValue
  onChange: (v: FieldValue) => void
  compact?: boolean
}) {
  if (field.type === 'checkbox')
    return <input type="checkbox" className="size-4 accent-brand-600" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
  if (field.type === 'select')
    return (
      <select
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className={cx('h-8 rounded-md border border-transparent bg-transparent px-1 text-sm hover:border-slate-200 dark:hover:border-slate-700', !compact && 'w-full border-slate-300 dark:border-slate-700')}
      >
        <option value="">–</option>
        {field.options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    )
  if (field.type === 'date')
    return (
      <input
        type="date"
        value={(value as string) ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="h-8 rounded-md bg-transparent px-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
      />
    )
  if (field.type === 'number')
    return (
      <InlineText
        value={value == null ? '' : String(value)}
        onSave={(v) => onChange(v.trim() === '' ? null : Number(v.replace(',', '.')) || 0)}
      />
    )
  return <InlineText value={(value as string) ?? ''} onSave={(v) => onChange(v || null)} />
}

function BulkAdd({ onClose }: { onClose: () => void }) {
  const addPeople = useStufe((s) => s.addPeople)
  const show = useToast((s) => s.show)
  const [text, setText] = useState('')
  const names = text
    .split(/\n|;|\t/)
    .map((n) => n.trim())
    .filter(Boolean)
  return (
    <Modal
      open
      onClose={onClose}
      title="Liste einfügen"
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={names.length === 0}
            onClick={() => {
              const n = addPeople(names)
              show(`${n} Person${n === 1 ? '' : 'en'} hinzugefügt${n < names.length ? ` (${names.length - n} schon vorhanden)` : ''}`)
              onClose()
            }}
          >
            {names.length} hinzufügen
          </Button>
        </>
      }
    >
      <p className="mb-2 text-sm text-slate-500">Ein Name pro Zeile – z. B. aus einer Tabelle oder Kursliste kopiert. Doppelte werden übersprungen.</p>
      <TextArea value={text} onChange={(e) => setText(e.target.value)} className="min-h-56" placeholder={'Anna Becker\nBen Schulz\nCem Yilmaz'} />
    </Modal>
  )
}

function FieldManager({ onClose }: { onClose: () => void }) {
  const fields = useStufe((s) => s.fields)
  const addField = useStufe((s) => s.addField)
  const updateField = useStufe((s) => s.updateField)
  const removeField = useStufe((s) => s.removeField)
  const [name, setName] = useState('')
  const [type, setType] = useState<FieldType>('text')
  const existing = new Set(fields.map((f) => f.name.toLowerCase()))
  return (
    <Modal open onClose={onClose} title="Eigene Felder" wide footer={<Button variant="primary" onClick={onClose}>Fertig</Button>}>
      <p className="mb-3 text-sm text-slate-500">Lege fest, was du pro Person festhalten willst. Felder erscheinen als Spalten in der Liste.</p>
      <ul className="mb-4 space-y-2">
        {fields.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
            <TextInput value={f.name} onChange={(e) => updateField(f.id, { name: e.target.value })} className="h-8 w-44" />
            <Badge>{TYPE_LABEL[f.type]}</Badge>
            {f.type === 'select' && (
              <TextInput
                value={f.options.join(', ')}
                onChange={(e) => updateField(f.id, { options: e.target.value.split(',').map((o) => o.trim()).filter(Boolean) })}
                placeholder="Optionen, mit Komma getrennt"
                className="h-8 min-w-40 flex-1"
              />
            )}
            <IconButton icon="trash" label="Feld löschen" className="ml-auto" onClick={() => removeField(f.id)} />
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          addField({ name: name.trim(), type, options: type === 'select' ? ['Option A', 'Option B'] : [] })
          setName('')
        }}
      >
        <Field label="Neues Feld">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Pulli-Größe" className="w-48" />
        </Field>
        <Field label="Typ">
          <Select value={type} onChange={(e) => setType(e.target.value as FieldType)} className="w-32">
            {(Object.keys(TYPE_LABEL) as FieldType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" variant="primary" icon="plus" disabled={!name.trim()}>
          Anlegen
        </Button>
      </form>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-500">Vorschläge</div>
        <div className="flex flex-wrap gap-1.5">
          {FIELD_SUGGESTIONS.filter((s) => !existing.has(s.name.toLowerCase())).map((s) => (
            <button
              key={s.name}
              onClick={() => addField(s)}
              className="rounded-full bg-slate-100 px-3 py-1 text-xs hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              + {s.name}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

function PersonDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const p = useStufe((s) => s.people.find((x) => x.id === id)) as Person
  const fields = useStufe((s) => s.fields)
  const update = useStufe((s) => s.updatePerson)
  const remove = useStufe((s) => s.removePerson)
  const setFieldValue = useStufe((s) => s.setFieldValue)
  const acts = useKonzert((s) => s.acts)
  const rehearsals = useKonzert((s) => s.rehearsals)
  const tickets = useKonzert((s) => s.tickets)
  const tasks = useCore((s) => s.tasks)
  const [confirm, setConfirm] = useState(false)
  const [newTag, setNewTag] = useState('')
  const a = attendanceByPerson(rehearsals).get(id)
  const myActs = acts.filter((x) => x.performers.includes(id))
  const myTasks = tasks.filter((t) => t.assigneeId === id && t.status !== 'done')
  const sold = tickets.filter((t) => t.personId === id).reduce((s, t) => s + t.count, 0)
  const allTags = [...new Set([...TAG_SUGGESTIONS, ...useStufe.getState().people.flatMap((x) => x.tags)])]
  const toggleTag = (t: string) => update(id, { tags: p.tags.includes(t) ? p.tags.filter((x) => x !== t) : [...p.tags, t] })

  return (
    <Modal
      open
      onClose={onClose}
      title={p.name}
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
              Wirklich entfernen
            </Button>
          ) : (
            <Button variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
              Entfernen
            </Button>
          )}
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <TextInput value={p.name} onChange={(e) => update(id, { name: e.target.value })} />
        </Field>
        <Field label="Instrument / Talent">
          <TextInput value={p.instrument} onChange={(e) => update(id, { instrument: e.target.value })} placeholder="z. B. Gitarre, Gesang" />
        </Field>
        <Field label="Kontakt (optional)">
          <TextInput value={p.contact} onChange={(e) => update(id, { contact: e.target.value })} placeholder="nur wenn nötig" />
        </Field>
        {fields.map((f) => (
          <Field key={f.id} label={f.name}>
            <FieldInput field={f} value={p.fields[f.id] ?? null} onChange={(v) => setFieldValue(id, f.id, v)} />
          </Field>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">Tags</div>
        <div className="flex flex-wrap gap-1.5">
          {allTags.map((t) => (
            <TagChip key={t} active={p.tags.includes(t)} onClick={() => toggleTag(t)}>
              {t}
            </TagChip>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (newTag.trim() && !p.tags.includes(newTag.trim())) update(id, { tags: [...p.tags, newTag.trim()] })
              setNewTag('')
            }}
          >
            <input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="+ eigener Tag"
              className="h-7 w-28 rounded-full bg-slate-100 px-3 text-xs outline-none dark:bg-slate-800"
            />
          </form>
        </div>
      </div>
      <div className="mt-4">
        <Field label="Notizen">
          <TextArea value={p.notes} onChange={(e) => update(id, { notes: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Anwesenheit" value={a?.rate != null ? `${Math.round(a.rate * 100)} %` : '–'} sub={a ? `${a.present + a.late}/${a.recorded} Proben` : 'noch keine'} />
        <MiniStat label="Nummern" value={String(myActs.length)} sub={myActs.map((x) => x.title).join(', ') || '–'} />
        <MiniStat label="Offene Aufgaben" value={String(myTasks.length)} sub={myTasks[0] ? `${myTasks[0].title}${myTasks[0].due ? ` · ${formatShort(myTasks[0].due)}` : ''}` : '–'} />
        <MiniStat label="Tickets verkauft" value={String(sold)} />
      </div>
      <p className="mt-3 text-xs text-slate-500">Die Stufenliste sehen nur du und deine Geräte. Mitglieder bekommen höchstens Namen in Programm und Aufgaben zu sehen.</p>
    </Modal>
  )
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="tabular text-lg font-semibold">{value}</div>
      {sub && <div className="truncate text-[11px] text-slate-500">{sub}</div>}
    </div>
  )
}
