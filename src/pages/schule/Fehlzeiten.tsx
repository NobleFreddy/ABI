/** Fehlzeiten: verpasste Stunden laut Stundenplan, Frist für die Entschuldigung, Text zum Ausdrucken. */
import { useState } from 'react'
import { useSchule, ABSENCE_STATUS, type Absence, type AbsenceStatus } from '../../store/schule'
import { useStore } from '../../store/store'
import { excuseDeadline, missedBySubject, missedLessons } from '../../lib/schule'
import { daysBetween, formatDate, formatShort, todayISO } from '../../lib/dates'
import { SubjectChip, useSubjectMap, useTimetable } from '../../components/schule'
import { useToast } from '../../components/kit'
import { Badge, Button, Card, Checkbox, EmptyState, Field, IconButton, Modal, PageHeader, Stat, TextArea, TextInput, cx } from '../../components/ui'

const NEXT: Record<AbsenceStatus, AbsenceStatus> = { offen: 'abgegeben', abgegeben: 'entschuldigt', entschuldigt: 'offen', unentschuldigt: 'offen' }

export function Fehlzeiten() {
  const absences = useSchule((s) => s.absences)
  const add = useSchule((s) => s.addAbsence)
  const update = useSchule((s) => s.updateAbsence)
  const remove = useSchule((s) => s.removeAbsence)
  const periods = useSchule((s) => s.periods)
  const ctx = useTimetable()
  const subjMap = useSubjectMap()
  const today = todayISO()
  const [f, setF] = useState({ from: today, to: today, allDay: true, periods: [] as number[], reason: 'Krankheit' })
  const [letter, setLetter] = useState<Absence | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)

  const sorted = [...absences].sort((a, b) => b.from.localeCompare(a.from))
  const bySubject = missedBySubject(absences, ctx)
  const total = [...bySubject.values()].reduce((s, x) => s + x.total, 0)
  const unexcused = [...bySubject.values()].reduce((s, x) => s + x.unexcused, 0)
  const openOnes = absences.filter((a) => a.status === 'offen')
  const singleDay = f.from === f.to

  return (
    <div>
      <PageHeader title="Fehlzeiten" subtitle="Kompass rechnet aus deinem Stundenplan aus, welche Stunden du verpasst hast, und erinnert dich an die Frist." />
      <div className="mb-6 grid grid-cols-3 gap-4 rounded-2xl border border-slate-200/70 bg-white p-4 dark:border-slate-800/80 dark:bg-slate-900/70">
        <Stat label="Fehlstunden" value={total} sub={`${absences.length} Fehlzeiten`} />
        <Stat label="unentschuldigt" value={unexcused} tone={unexcused ? 'bad' : undefined} />
        <Stat label="Entschuldigung offen" value={openOnes.length} tone={openOnes.length ? 'bad' : 'good'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="Fehlzeit eintragen" icon="plus">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                const to = f.to < f.from ? f.from : f.to
                add({ from: f.from, to, periods: !f.allDay && f.from === to ? f.periods : [], reason: f.reason })
                setF({ ...f, periods: [] })
              }}
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="von">
                  <TextInput type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} />
                </Field>
                <Field label="bis">
                  <TextInput type="date" value={f.to} min={f.from} onChange={(e) => setF({ ...f, to: e.target.value })} />
                </Field>
                <div className="col-span-2 sm:col-span-1">
                  <Field label="Grund">
                    <TextInput value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
                  </Field>
                </div>
              </div>
              {singleDay && <Checkbox checked={f.allDay} onChange={(v) => setF({ ...f, allDay: v })} label="ganzer Tag" />}
              {singleDay && !f.allDay && (
                <div className="flex flex-wrap gap-1.5">
                  {periods.map((p) => {
                    const on = f.periods.includes(p.n)
                    return (
                      <button
                        key={p.n}
                        type="button"
                        onClick={() => setF({ ...f, periods: on ? f.periods.filter((x) => x !== p.n) : [...f.periods, p.n] })}
                        className={cx('rounded-md px-2.5 py-1 text-xs font-medium', on ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}
                      >
                        {p.n}.
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {(() => {
                    const m = missedLessons({ from: f.from, to: f.to < f.from ? f.from : f.to, periods: !f.allDay && singleDay ? f.periods : [] }, ctx)
                    const n = m.reduce((s, x) => s + x.count, 0)
                    return ctx.lessons.length ? `${n} Unterrichtsstunden laut Stundenplan` : 'Ohne Stundenplan kann Kompass die Stunden nicht zählen.'
                  })()}
                </span>
                <Button type="submit" variant="primary" icon="plus" disabled={!singleDay ? false : !f.allDay && f.periods.length === 0}>
                  Eintragen
                </Button>
              </div>
            </form>
          </Card>

          {sorted.length === 0 ? (
            <Card>
              <EmptyState icon="check" title="Keine Fehlzeiten">
                Hoffentlich bleibt das so. Wenn doch: hier eintragen, Kompass kümmert sich um Frist und Text.
              </EmptyState>
            </Card>
          ) : (
            <ul className="space-y-2">
              {sorted.map((a) => {
                const missed = missedLessons(a, ctx)
                const n = missed.reduce((s, x) => s + x.count, 0)
                const deadline = excuseDeadline(a, ctx)
                const left = daysBetween(today, deadline)
                const subjCounts = new Map<string, number>()
                for (const m of missed) subjCounts.set(m.subjectId, (subjCounts.get(m.subjectId) ?? 0) + m.count)
                return (
                  <li key={a.id} className="rounded-2xl border border-slate-200/70 bg-white p-3 dark:border-slate-800/80 dark:bg-slate-900/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {a.from === a.to ? formatDate(a.from) : `${formatShort(a.from)} – ${formatDate(a.to)}`}
                      </span>
                      {a.periods.length > 0 && <span className="text-xs text-slate-500">{[...a.periods].sort((x, y) => x - y).join('., ')}. Stunde</span>}
                      <span className="text-xs text-slate-500">· {a.reason || 'ohne Grund'}</span>
                      <button onClick={() => update(a.id, { status: NEXT[a.status], submittedAt: NEXT[a.status] === 'abgegeben' ? today : a.submittedAt })} className="ml-auto" title="Klicken: Status weiterschalten">
                        <Badge tone={ABSENCE_STATUS[a.status].tone}>{ABSENCE_STATUS[a.status].label}</Badge>
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span>{n} Std.</span>
                      {[...subjCounts.entries()].map(([id, c]) => (
                        <span key={id} className="inline-flex items-center gap-1">
                          <SubjectChip subject={subjMap.get(id)} className="py-0 text-[10px]" />
                          {c}
                        </span>
                      ))}
                    </div>
                    {a.status === 'offen' && (
                      <div className={cx('mt-2 text-xs font-medium', left < 0 ? 'text-rose-600' : left <= 2 ? 'text-amber-600' : 'text-slate-600 dark:text-slate-300')}>
                        Entschuldigung abgeben bis {formatDate(deadline)}
                        {left < 0 ? ` – Frist seit ${-left} Tag${left === -1 ? '' : 'en'} vorbei` : left === 0 ? ' – heute!' : ` – noch ${left} Tag${left === 1 ? '' : 'e'}`}
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" icon="printer" onClick={() => setLetter(a)}>
                        Entschuldigung
                      </Button>
                      {a.status !== 'unentschuldigt' && a.status !== 'entschuldigt' && (
                        <Button size="sm" variant="ghost" onClick={() => update(a.id, { status: 'unentschuldigt' })}>
                          als unentschuldigt markieren
                        </Button>
                      )}
                      <span className="ml-auto">
                        {confirm === a.id ? (
                          <Button size="sm" variant="danger" onClick={() => remove(a.id)}>
                            Löschen
                          </Button>
                        ) : (
                          <IconButton icon="trash" label="Löschen" onClick={() => setConfirm(a.id)} />
                        )}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="lg:col-span-2">
          <Card title="Pro Fach" icon="book">
            {bySubject.size === 0 ? (
              <p className="text-sm text-slate-500">Noch keine verpassten Stunden.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {[...bySubject.entries()]
                  .sort((a, b) => b[1].total - a[1].total)
                  .map(([id, v]) => (
                    <li key={id} className="flex items-center gap-2">
                      <SubjectChip subject={subjMap.get(id)} />
                      <span className="flex-1 truncate">{subjMap.get(id)?.name ?? '?'}</span>
                      <span className="tabular">{v.total} Std.</span>
                      {v.unexcused > 0 && <span className="tabular text-xs text-rose-600">{v.unexcused} unent.</span>}
                    </li>
                  ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-slate-500">Status per Klick: offen → abgegeben → entschuldigt. Frist und Ferien stellst du im Stundenplan unter „Zeiten & Ferien“ ein.</p>
          </Card>
        </div>
      </div>
      {letter && <ExcuseLetter absence={letter} onClose={() => setLetter(null)} />}
    </div>
  )
}

function ExcuseLetter({ absence, onClose }: { absence: Absence; onClose: () => void }) {
  const name = useStore((s) => s.settings.name)
  const ctx = useTimetable()
  const subjMap = useSubjectMap()
  const show = useToast((s) => s.show)
  const counts = new Map<string, number>()
  for (const m of missedLessons(absence, ctx)) counts.set(m.subjectId, (counts.get(m.subjectId) ?? 0) + m.count)
  const when =
    absence.from === absence.to
      ? `am ${formatDate(absence.from)}${absence.periods.length ? ` in der ${[...absence.periods].sort((a, b) => a - b).join('., ')}. Stunde` : ''}`
      : `vom ${formatDate(absence.from)} bis zum ${formatDate(absence.to)}`
  const list = [...counts.entries()].map(([id, c]) => `${subjMap.get(id)?.name ?? 'Unterricht'} (${c} Std.)`).join(', ')
  const initial = `Entschuldigung

Hiermit entschuldige ich mein Fehlen ${when}.
Grund: ${absence.reason || '…'}
${list ? `\nVersäumter Unterricht: ${list}\n` : ''}
Ich bitte, mein Fehlen zu entschuldigen.

Ort, ${formatDate(todayISO())}


______________________________
${name || 'Name'}`
  const [text, setText] = useState(initial)
  return (
    <Modal
      open
      onClose={onClose}
      title="Entschuldigung"
      wide
      footer={
        <>
          <Button
            icon="checkSquare"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text)
                show('Text kopiert')
              } catch {
                show('Kopieren nicht möglich – bitte markieren und kopieren')
              }
            }}
          >
            Kopieren
          </Button>
          <Button
            variant="primary"
            icon="printer"
            onClick={() => {
              const w = window.open('', '_blank', 'width=700,height=800')
              if (!w) return
              const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
              w.document.write(`<!doctype html><title>Entschuldigung</title><pre style="font:15px/1.6 system-ui,sans-serif;white-space:pre-wrap;margin:3cm 2.5cm">${esc}</pre>`)
              w.document.close()
              w.focus()
              w.print()
            }}
          >
            Drucken
          </Button>
        </>
      }
    >
      <TextArea value={text} onChange={(e) => setText(e.target.value)} className="min-h-80 font-mono text-[13px]" />
      <p className="mt-2 text-xs text-slate-500">Vorlage zum Anpassen. Bist du noch nicht volljährig, unterschreiben deine Eltern. Ort und ggf. ein Attest ergänzen, falls eure Schule das verlangt.</p>
    </Modal>
  )
}
