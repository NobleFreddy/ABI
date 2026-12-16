/** Notizen & Ideen: Inbox für schnelle Einfälle, Notizen mit [[Verlinkungen]], #Tags und Rückverweisen. */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useLeben, type Note } from '../store/leben'
import { backlinks, extractLinks, extractTags, findByTitle, noteTitle } from '../lib/notes'
import { createFromParsed, describeParsed, parseInput } from '../lib/create'
import { formatDay, todayISO } from '../lib/dates'
import { useToast } from '../components/kit'
import { Icon } from '../components/Icon'
import { Button, Card, EmptyState, IconButton, PageHeader, Tabs, TextArea, TextInput, cx } from '../components/ui'

export function Notizen() {
  const notes = useLeben((s) => s.notes)
  const addNote = useLeben((s) => s.addNote)
  const [params, setParams] = useSearchParams()
  const view = (params.get('ansicht') as 'inbox' | 'notizen') || (notes.some((n) => n.inbox) && !params.get('id') ? 'inbox' : 'notizen')
  const selId = params.get('id')
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) (v ? p.set(k, v) : p.delete(k))
    setParams(p, { replace: true })
  }
  const inbox = notes.filter((n) => n.inbox)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return notes
      .filter((n) => !n.inbox && (!t || `${n.title} ${n.body}`.toLowerCase().includes(t)) && (!tag || extractTags(n.body).includes(tag)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  }, [notes, q, tag])
  const tags = useMemo(() => [...new Set(notes.filter((n) => !n.inbox).flatMap((n) => extractTags(n.body)))].sort(), [notes])
  const selected = notes.find((n) => n.id === selId) ?? null

  return (
    <div>
      <PageHeader
        title="Notizen & Ideen"
        subtitle="Ideen schnell in die Inbox, später sortieren. Notizen verlinkst du mit [[Titel]]."
        actions={
          <>
            <Tabs
              value={view}
              onChange={(v) => set({ ansicht: v, id: null })}
              tabs={[
                { value: 'inbox', label: <>Inbox{inbox.length ? <span className="ml-1 text-slate-400">{inbox.length}</span> : null}</> },
                { value: 'notizen', label: 'Notizen' },
              ]}
            />
            <Button
              variant="primary"
              icon="plus"
              onClick={() => {
                const id = addNote({ title: '', body: '' })
                set({ ansicht: 'notizen', id })
              }}
            >
              Notiz
            </Button>
          </>
        }
      />
      {view === 'inbox' ? (
        <Inbox onOpen={(id) => set({ ansicht: 'notizen', id })} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-2">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Notizen durchsuchen …" />
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <button key={t} onClick={() => setTag(tag === t ? null : t)} className={cx('rounded-full px-2.5 py-0.5 text-xs', tag === t ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}>
                    #{t}
                  </button>
                ))}
              </div>
            )}
            {list.length === 0 ? (
              <p className="px-1 text-sm text-slate-500">{notes.some((n) => !n.inbox) ? 'Nichts gefunden.' : 'Noch keine Notizen.'}</p>
            ) : (
              <ul className="space-y-1.5">
                {list.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => set({ id: n.id })}
                      className={cx(
                        'w-full rounded-xl border px-3 py-2 text-left transition',
                        n.id === selId ? 'border-slate-900 bg-white dark:border-white dark:bg-slate-900' : 'border-slate-200/70 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70',
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {n.pinned && <Icon name="target" className="size-3.5 text-amber-500" />}
                        <span className="truncate font-medium">{noteTitle(n)}</span>
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body.replace(/\n+/g, ' ').slice(0, 140) || 'leer'}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400">{formatDay(n.updatedAt.slice(0, 10))}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="lg:col-span-3">
            {selected ? (
              <NoteEditor key={selected.id} note={selected} onOpen={(id) => set({ id })} onDeleted={() => set({ id: null })} />
            ) : (
              <Card>
                <EmptyState icon="edit" title="Notiz auswählen oder neu anlegen">
                  Schreib mit einfachen Zeichen: <code># Überschrift</code>, <code>- Liste</code>, <code>- [ ] Checkbox</code>, <code>**fett**</code>, <code>[[Andere Notiz]]</code> und <code>#tag</code>.
                </EmptyState>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Inbox({ onOpen }: { onOpen: (id: string) => void }) {
  const notes = useLeben((s) => s.notes).filter((n) => n.inbox)
  const addNote = useLeben((s) => s.addNote)
  const update = useLeben((s) => s.updateNote)
  const remove = useLeben((s) => s.removeNote)
  const show = useToast((s) => s.show)
  const [text, setText] = useState('')
  return (
    <div className="mx-auto max-w-2xl">
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          addNote({ body: text.trim(), inbox: true })
          setText('')
        }}
      >
        <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="Idee festhalten … (überall auch mit Strg + K und „Idee: …“)" autoFocus />
        <Button type="submit" variant="primary" icon="inbox" disabled={!text.trim()}>
          Ablegen
        </Button>
      </form>
      {notes.length === 0 ? (
        <Card>
          <EmptyState icon="inbox" title="Inbox ist leer">
            Hier landen schnelle Einfälle. Später machst du daraus eine Aufgabe, eine Notiz – oder löschst sie.
          </EmptyState>
        </Card>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => {
            const p = parseInput(n.body)
            return (
              <li key={n.id} className="rounded-2xl border border-slate-200/70 bg-white p-3 dark:border-slate-800/80 dark:bg-slate-900/70">
                <div className="text-sm whitespace-pre-wrap">{n.body}</div>
                <div className="mt-1 text-[10px] text-slate-400">{formatDay(n.createdAt.slice(0, 10))}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    icon="checkSquare"
                    title={describeParsed(p)}
                    onClick={() => {
                      const r = createFromParsed(p.kind === 'idea' ? { ...p, kind: 'task' } : p)
                      remove(n.id)
                      show(r.msg, r.href)
                    }}
                  >
                    → {p.kind === 'event' ? 'Termin' : p.kind === 'rehearsal' ? 'Probe' : 'Aufgabe'}
                  </Button>
                  <Button
                    size="sm"
                    icon="edit"
                    onClick={() => {
                      update(n.id, { inbox: false })
                      onOpen(n.id)
                    }}
                  >
                    → Notiz
                  </Button>
                  <IconButton icon="trash" label="Löschen" className="ml-auto" onClick={() => remove(n.id)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function NoteEditor({ note, onOpen, onDeleted }: { note: Note; onOpen: (id: string) => void; onDeleted: () => void }) {
  const notes = useLeben((s) => s.notes)
  const update = useLeben((s) => s.updateNote)
  const remove = useLeben((s) => s.removeNote)
  const addNote = useLeben((s) => s.addNote)
  const [mode, setMode] = useState<'schreiben' | 'ansehen'>(note.body ? 'ansehen' : 'schreiben')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => setConfirm(false), [note.id])
  const back = backlinks(notes, note)
  const openLink = (title: string) => {
    const target = findByTitle(notes, title)
    if (target) onOpen(target.id)
    else onOpen(addNote({ title, body: '' }))
  }
  const toggleCheckbox = (line: number) => {
    const lines = note.body.split('\n')
    lines[line] = lines[line].replace(/^(\s*[-*]\s+\[)( |x|X)(\])/, (_, a, b, c) => `${a}${b === ' ' ? 'x' : ' '}${c}`)
    update(note.id, { body: lines.join('\n') })
  }
  return (
    <Card
      action={
        <div className="flex items-center gap-1">
          <Tabs
            value={mode}
            onChange={setMode}
            tabs={[
              { value: 'schreiben', label: 'Schreiben' },
              { value: 'ansehen', label: 'Ansehen' },
            ]}
          />
          <IconButton icon="target" label={note.pinned ? 'Nicht mehr anheften' : 'Anheften'} onClick={() => update(note.id, { pinned: !note.pinned })} className={note.pinned ? 'text-amber-500' : ''} />
          {confirm ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                remove(note.id)
                onDeleted()
              }}
            >
              Löschen
            </Button>
          ) : (
            <IconButton icon="trash" label="Notiz löschen" onClick={() => setConfirm(true)} />
          )}
        </div>
      }
    >
      <TextInput value={note.title} onChange={(e) => update(note.id, { title: e.target.value })} placeholder="Titel" className="mb-3 border-0 px-0 text-xl font-semibold focus:ring-0" />
      {mode === 'schreiben' ? (
        <TextArea
          autoFocus={!note.body}
          value={note.body}
          onChange={(e) => update(note.id, { body: e.target.value })}
          placeholder={'# Überschrift\n- Punkt\n- [ ] Zu erledigen\nSiehe auch [[Andere Notiz]] #idee'}
          className="min-h-[22rem] font-mono text-[13px] leading-relaxed"
        />
      ) : (
        <div className="min-h-40" onDoubleClick={() => setMode('schreiben')}>
          {note.body.trim() ? <NoteView body={note.body} onLink={openLink} onToggle={toggleCheckbox} /> : <p className="text-sm text-slate-500">Leer – auf „Schreiben“ klicken.</p>}
        </div>
      )}
      {(back.length > 0 || extractLinks(note.body).length > 0) && (
        <div className="mt-5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
          {back.length > 0 && (
            <div className="mb-2">
              <span className="font-medium text-slate-500">Verlinkt von: </span>
              {back.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && ', '}
                  <button className="text-brand-600 hover:underline" onClick={() => onOpen(b.id)}>
                    {noteTitle(b)}
                  </button>
                </span>
              ))}
            </div>
          )}
          {extractLinks(note.body).some((l) => !findByTitle(notes, l)) && (
            <div className="text-slate-500">Verweise auf noch nicht vorhandene Notizen werden beim Anklicken angelegt.</div>
          )}
        </div>
      )}
      <p className="mt-3 text-[10px] text-slate-400">Zuletzt geändert {formatDay(note.updatedAt.slice(0, 10))} · erstellt {formatDay(note.createdAt.slice(0, 10) || todayISO())}</p>
    </Card>
  )
}

/** Kleiner Markdown-Darsteller: Überschriften, Listen, Checkboxen, **fett**, [[Links]], #tags. */
function NoteView({ body, onLink, onToggle }: { body: string; onLink: (title: string) => void; onToggle: (line: number) => void }) {
  const inline = (s: string, key: string): ReactNode[] => {
    const out: ReactNode[] = []
    const re = /(\[\[[^\]\n]+\]\]|\*\*[^*]+\*\*|(?:^|\s)#[\p{L}\d_-]{2,30}|https?:\/\/\S+)/gu
    let last = 0
    let i = 0
    for (const m of s.matchAll(re)) {
      const idx = m.index ?? 0
      if (idx > last) out.push(s.slice(last, idx))
      const t = m[0]
      if (t.startsWith('[[')) {
        const title = t.slice(2, -2)
        out.push(
          <button key={`${key}-${i++}`} onClick={() => onLink(title)} className="rounded bg-brand-50 px-1 text-brand-700 hover:underline dark:bg-brand-900/40 dark:text-brand-300">
            {title}
          </button>,
        )
      } else if (t.startsWith('**')) out.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>)
      else if (t.trim().startsWith('#')) {
        if (t.startsWith(' ')) out.push(' ')
        out.push(
          <span key={`${key}-${i++}`} className="text-sky-600 dark:text-sky-400">
            {t.trim()}
          </span>,
        )
      } else
        out.push(
          <a key={`${key}-${i++}`} href={t} target="_blank" rel="noreferrer noopener" className="text-brand-600 underline">
            {t}
          </a>,
        )
      last = idx + t.length
    }
    if (last < s.length) out.push(s.slice(last))
    return out
  }
  const lines = body.split('\n')
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {lines.map((l, i) => {
        const key = `l${i}`
        let m: RegExpMatchArray | null
        if ((m = l.match(/^(#{1,3})\s+(.*)$/))) {
          const cls = m[1].length === 1 ? 'mt-3 text-lg font-semibold' : m[1].length === 2 ? 'mt-2 text-base font-semibold' : 'mt-2 font-semibold'
          return (
            <div key={key} className={cls}>
              {inline(m[2], key)}
            </div>
          )
        }
        if ((m = l.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/)))
          return (
            <label key={key} className="flex cursor-pointer items-start gap-2">
              <input type="checkbox" className="mt-1 size-4 accent-brand-600" checked={m[1] !== ' '} onChange={() => onToggle(i)} />
              <span className={m[1] !== ' ' ? 'text-slate-400 line-through' : ''}>{inline(m[2], key)}</span>
            </label>
          )
        if ((m = l.match(/^\s*[-*]\s+(.*)$/)))
          return (
            <div key={key} className="flex gap-2 pl-1">
              <span className="text-slate-400">•</span>
              <span>{inline(m[1], key)}</span>
            </div>
          )
        if ((m = l.match(/^\s*(\d+)[.)]\s+(.*)$/)))
          return (
            <div key={key} className="flex gap-2 pl-1">
              <span className="tabular text-slate-400">{m[1]}.</span>
              <span>{inline(m[2], key)}</span>
            </div>
          )
        if (!l.trim()) return <div key={key} className="h-2" />
        return <p key={key}>{inline(l, key)}</p>
      })}
    </div>
  )
}
