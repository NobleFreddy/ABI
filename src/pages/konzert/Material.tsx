/** Material & Technik: was gebraucht wird, wer es besorgt, was ausgeliehen ist. */
import { useState } from 'react'
import { MATERIAL_CATEGORIES, useKonzert, type MaterialItem } from '../../store/konzert'
import { useStufe } from '../../store/stufe'
import { materialSummary } from '../../lib/konzert'
import { PersonSelect } from '../../components/kit'
import { Button, Card, EmptyState, IconButton, PageHeader, Select, TextInput, cx } from '../../components/ui'

const STATUS: Record<MaterialItem['status'], { label: string; cls: string; next: MaterialItem['status'] }> = {
  fehlt: { label: 'fehlt', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300', next: 'organisiert' },
  organisiert: { label: 'organisiert', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300', next: 'da' },
  da: { label: 'da ✓', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300', next: 'fehlt' },
}

export function KonzertMaterial() {
  const items = useKonzert((s) => s.material)
  const add = useKonzert((s) => s.addMaterial)
  const update = useKonzert((s) => s.updateMaterial)
  const remove = useKonzert((s) => s.removeMaterial)
  const people = useStufe((s) => s.people)
  const [f, setF] = useState({ name: '', category: 'Ton', qty: '1' })
  const sum = materialSummary(items)
  const cats = MATERIAL_CATEGORIES.filter((c) => items.some((i) => i.category === c))

  return (
    <div>
      <PageHeader
        title="Material & Technik"
        subtitle={`${sum.ready} von ${sum.total} da · ${sum.missing} fehlen${sum.toReturn ? ` · ${sum.toReturn} noch zurückgeben` : ''}`}
        actions={
          <Button size="sm" icon="printer" onClick={() => window.print()} className="no-print">
            Checkliste drucken
          </Button>
        }
      />
      <form
        className="no-print mb-5 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_5rem_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          if (!f.name.trim()) return
          add({ name: f.name.trim(), category: f.category, qty: Math.max(1, Number(f.qty) || 1) })
          setF({ ...f, name: '', qty: '1' })
        }}
      >
        <div className="col-span-2 sm:col-span-1">
          <TextInput value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="z. B. Funkmikrofon, Kabeltrommel, Notenständer" />
        </div>
        <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {MATERIAL_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <TextInput inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} title="Anzahl" />
        <Button type="submit" variant="primary" icon="plus" disabled={!f.name.trim()}>
          Hinzufügen
        </Button>
      </form>
      {items.length === 0 ? (
        <Card>
          <EmptyState icon="package" title="Noch nichts auf der Liste">
            Sammle hier alles, was fürs Konzert gebraucht wird – und wer sich darum kümmert.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-5">
          {cats.map((c) => (
            <Card key={c} title={c} icon="package" bodyClass="p-1.5">
              <ul>
                {items
                  .filter((i) => i.category === c)
                  .map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <button onClick={() => update(i.id, { status: STATUS[i.status].next })} className={cx('w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-medium', STATUS[i.status].cls)} title="Klicken: Status weiterschalten">
                        {STATUS[i.status].label}
                      </button>
                      <span className="tabular w-8 text-right text-xs text-slate-500">{i.qty}×</span>
                      <span className="min-w-32 flex-1 text-sm font-medium">{i.name}</span>
                      <div className="w-40">
                        <PersonSelect value={i.personId} onChange={(id) => update(i.id, { personId: id })} placeholder="— wer? —" />
                      </div>
                      <div className="w-36">
                        <TextInput value={i.source} onChange={(e) => update(i.id, { source: e.target.value })} placeholder="geliehen von …" />
                      </div>
                      {i.source && (
                        <label className="flex items-center gap-1 text-[11px] text-slate-500">
                          <input type="checkbox" className="size-3.5 accent-brand-600" checked={i.returned} onChange={(e) => update(i.id, { returned: e.target.checked })} />
                          zurück
                        </label>
                      )}
                      <IconButton icon="trash" label="Löschen" onClick={() => remove(i.id)} />
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
          {people.length === 0 && <p className="text-xs text-slate-500">Tipp: Mit einer Stufenliste kannst du jedem Teil eine verantwortliche Person zuordnen.</p>}
        </div>
      )}
    </div>
  )
}
