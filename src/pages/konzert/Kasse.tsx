/** Kasse & Tickets: Ticketverkauf pro Person, Einnahmen/Ausgaben, Budget. */
import { useState } from 'react'
import { TXN_CATEGORIES, useKonzert } from '../../store/konzert'
import { useStufe } from '../../store/stufe'
import { cashSummary, euro, salesBySeller } from '../../lib/konzert'
import { formatShort, todayISO } from '../../lib/dates'
import { PersonSelect } from '../../components/kit'
import { Button, Card, IconButton, PageHeader, ProgressBar, Select, Stat, TextInput, cx } from '../../components/ui'

const num = (s: string) => Number(s.replace(',', '.')) || 0

export function KonzertKasse() {
  const info = useKonzert((s) => s.info)
  const tickets = useKonzert((s) => s.tickets)
  const txns = useKonzert((s) => s.txns)
  const sum = cashSummary(tickets, txns)
  const budgetUse = info.budget ? sum.expenses / info.budget : null

  return (
    <div>
      <PageHeader title="Kasse & Tickets" subtitle="Ticketverkäufe, Einnahmen und Ausgaben im Blick." />
      <div className="mb-6 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200/70 bg-white p-4 sm:grid-cols-4 dark:border-slate-800/80 dark:bg-slate-900/70">
        <Stat label="Kassenstand" value={euro(sum.balance)} tone={sum.balance < 0 ? 'bad' : 'good'} />
        <Stat label="Einnahmen" value={euro(sum.income)} sub={`davon Tickets ${euro(sum.ticketIncome)}`} />
        <Stat label="Ausgaben" value={euro(sum.expenses)} sub={info.budget ? `Budget ${euro(info.budget)}` : 'kein Budget gesetzt'} />
        <Stat label="Tickets" value={`${sum.ticketCount}${info.capacity ? ` / ${info.capacity}` : ''}`} sub={sum.ticketOpen ? `${euro(sum.ticketOpen)} noch offen` : 'alles bezahlt'} />
      </div>
      {budgetUse != null && (
        <div className="mb-6">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>Budget verbraucht</span>
            <span>{Math.round(budgetUse * 100)} %</span>
          </div>
          <ProgressBar value={budgetUse} color={budgetUse > 1 ? '#e11d48' : budgetUse > 0.85 ? '#f59e0b' : 'var(--area-konzert)'} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Tickets />
        <Buchungen />
      </div>
    </div>
  )
}

function Tickets() {
  const info = useKonzert((s) => s.info)
  const tickets = useKonzert((s) => s.tickets)
  const add = useKonzert((s) => s.addTicket)
  const update = useKonzert((s) => s.updateTicket)
  const remove = useKonzert((s) => s.removeTicket)
  const people = useStufe((s) => s.people)
  const [f, setF] = useState({ personId: null as string | null, buyer: '', count: '1', price: String(info.ticketPrice ?? ''), paid: false })
  const bySeller = [...salesBySeller(tickets).entries()].sort((a, b) => b[1].count - a[1].count)
  const name = (id: string) => (id === '—' ? 'ohne Verkäufer' : (people.find((p) => p.id === id)?.name ?? '?'))

  return (
    <Card title="Tickets" icon="wallet">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          add({ personId: f.personId, buyer: f.buyer, count: Math.max(1, Math.round(num(f.count))), price: num(f.price), paid: f.paid, date: todayISO() })
          setF({ ...f, buyer: '', count: '1', paid: false })
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <PersonSelect value={f.personId} onChange={(id) => setF({ ...f, personId: id })} placeholder="— verkauft von —" />
          <TextInput value={f.buyer} onChange={(e) => setF({ ...f, buyer: e.target.value })} placeholder="Käufer (optional)" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            Anzahl
            <span className="w-14">
              <TextInput inputMode="numeric" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} />
            </span>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            je €
            <span className="w-20">
              <TextInput inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
            </span>
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <input type="checkbox" className="size-4 accent-brand-600" checked={f.paid} onChange={(e) => setF({ ...f, paid: e.target.checked })} /> bezahlt
          </label>
          <Button type="submit" variant="primary" icon="plus" className="ml-auto">
            Verkauf
          </Button>
        </div>
      </form>
      {bySeller.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-slate-500">Pro Verkäufer:in</div>
          <ul className="space-y-1 text-sm">
            {bySeller.map(([id, s]) => (
              <li key={id} className="flex items-center gap-2">
                <span className="flex-1">{name(id)}</span>
                <span className="tabular text-slate-500">{s.count} Tickets</span>
                {s.open > 0 && <span className="tabular text-xs text-rose-600">{euro(s.open)} offen</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {tickets.length > 0 && (
        <ul className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {[...tickets].reverse().map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-1.5">
              <button
                onClick={() => update(t.id, { paid: !t.paid })}
                className={cx('rounded px-1.5 py-0.5 text-[11px] font-medium', t.paid ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300')}
                title="Klicken: bezahlt/offen"
              >
                {t.paid ? 'bezahlt' : 'offen'}
              </button>
              <span className="tabular">{t.count}×</span>
              <span className="min-w-0 flex-1 truncate">
                {t.buyer || 'Ticket'} <span className="text-xs text-slate-400">· {t.personId ? name(t.personId) : '—'} · {formatShort(t.date)}</span>
              </span>
              <span className="tabular">{euro(t.count * t.price)}</span>
              <IconButton icon="trash" label="Löschen" onClick={() => remove(t.id)} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Buchungen() {
  const txns = useKonzert((s) => s.txns)
  const add = useKonzert((s) => s.addTxn)
  const remove = useKonzert((s) => s.removeTxn)
  const [f, setF] = useState({ title: '', amount: '', category: 'Technik', kind: 'out' as 'in' | 'out', date: todayISO() })
  return (
    <Card title="Einnahmen & Ausgaben" icon="list">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          const a = Math.abs(num(f.amount))
          if (!f.title.trim() || !a) return
          add({ title: f.title.trim(), amount: f.kind === 'in' ? a : -a, category: f.category, date: f.date, note: '' })
          setF({ ...f, title: '', amount: '' })
        }}
      >
        <div className="grid grid-cols-[8.5rem_1fr] gap-2">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as 'in' | 'out' })}>
            <option value="out">Ausgabe</option>
            <option value="in">Einnahme</option>
          </Select>
          <TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="z. B. Mikrofon-Miete" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-28">
            <TextInput inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="Betrag €" />
          </span>
          <span className="w-36">
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              {TXN_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </span>
          <Button type="submit" variant="primary" icon="plus" className="ml-auto">
            Buchen
          </Button>
        </div>
      </form>
      {txns.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Noch keine Buchungen. Ticketverkäufe zählen automatisch als Einnahme, sobald sie bezahlt sind.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {[...txns].sort((a, b) => b.date.localeCompare(a.date)).map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-1.5">
              <span className="tabular w-12 text-xs text-slate-500">{formatShort(t.date)}</span>
              <span className="min-w-0 flex-1 truncate">
                {t.title} <span className="text-xs text-slate-400">· {t.category}</span>
              </span>
              <span className={cx('tabular font-medium', t.amount < 0 ? 'text-rose-600' : 'text-emerald-600')}>{euro(t.amount)}</span>
              <IconButton icon="trash" label="Löschen" onClick={() => remove(t.id)} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
