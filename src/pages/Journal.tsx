/** Journal: Tagesfrage, Highlight, freier Text, Stimmung – mit Rückblick („vor einer Woche …“) und Suche. */
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useLeben } from '../store/leben'
import { hasJournal, journalStreak, promptFor } from '../lib/habits'
import { addDays, formatDate, formatDay, formatMonth, parseISO, todayISO, toISO } from '../lib/dates'
import { CheckIn, MOODS, moodColor } from '../components/leben'
import { Icon } from '../components/Icon'
import { Button, Card, IconButton, PageHeader, TextArea, TextInput, cx } from '../components/ui'

export function Journal() {
  const journal = useLeben((s) => s.journal)
  const days = useLeben((s) => s.days)
  const setJournal = useLeben((s) => s.setJournal)
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const date = params.get('tag') && params.get('tag')! <= today ? params.get('tag')! : today
  const go = (d: string) => setParams(d === today ? {} : { tag: d }, { replace: true })
  const e = journal[date]
  const prompt = e?.prompt || promptFor(date)
  const [q, setQ] = useState('')

  const set = (patch: Parameters<typeof setJournal>[1]) => setJournal(date, { prompt, ...patch })
  const streak = journalStreak(journal, today)
  const count = Object.values(journal).filter(hasJournal).length

  const lookback = [
    { label: 'Vor einer Woche', d: addDays(date, -7) },
    { label: 'Vor einem Monat', d: toISO(new Date(parseISO(date).getFullYear(), parseISO(date).getMonth() - 1, parseISO(date).getDate())) },
    { label: 'Vor einem Jahr', d: toISO(new Date(parseISO(date).getFullYear() - 1, parseISO(date).getMonth(), parseISO(date).getDate())) },
  ].filter((x) => hasJournal(journal[x.d]))

  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    return Object.entries(journal)
      .filter(([, x]) => `${x.answer} ${x.highlight} ${x.text}`.toLowerCase().includes(t))
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 20)
  }, [q, journal])

  return (
    <div>
      <PageHeader
        title="Journal"
        subtitle={count ? `${count} ${count === 1 ? 'Eintrag' : 'Einträge'}${streak ? ` · ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge geschrieben` : ''}` : 'Ein paar Sätze am Tag – mit einer Frage, damit der Anfang leichtfällt.'}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <IconButton icon="chevronLeft" label="Vorheriger Tag" onClick={() => go(addDays(date, -1))} />
            <div className="min-w-0 flex-1 text-center">
              <div className="font-semibold">{date === today ? 'Heute' : date === addDays(today, -1) ? 'Gestern' : formatDate(date)}</div>
              {date !== today && date !== addDays(today, -1) ? null : <div className="text-xs text-slate-500">{formatDate(date)}</div>}
            </div>
            <IconButton icon="chevronRight" label="Nächster Tag" onClick={() => date < today && go(addDays(date, 1))} />
            {date !== today && (
              <Button size="sm" onClick={() => go(today)}>
                Heute
              </Button>
            )}
          </div>
          <Card>
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold tracking-wider text-brand-600 uppercase dark:text-brand-400">
              <Icon name="sparkles" className="size-3.5" />
              Frage des Tages
            </div>
            <p className="mb-2 text-lg font-medium">{prompt}</p>
            <TextArea value={e?.answer ?? ''} onChange={(ev) => set({ answer: ev.target.value })} placeholder="Schreib einfach los …" className="min-h-24" />
            <div className="mt-4">
              <div className="mb-1 text-xs font-medium text-slate-500">Highlight des Tages (ein Satz)</div>
              <TextInput value={e?.highlight ?? ''} onChange={(ev) => set({ highlight: ev.target.value })} placeholder="Das Beste heute war …" />
            </div>
            <div className="mt-4">
              <div className="mb-1 text-xs font-medium text-slate-500">Was sonst noch?</div>
              <TextArea value={e?.text ?? ''} onChange={(ev) => set({ text: ev.target.value })} placeholder="Gedanken, Erlebnisse, Pläne …" className="min-h-32" />
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <CheckIn date={date} />
            </div>
            <p className="mt-3 text-[11px] text-slate-500">Wird automatisch gespeichert – auf deinen Geräten und in deiner privaten Cloud, sichtbar nur für dich.</p>
          </Card>
        </div>

        <div className="space-y-4">
          <MonthDots date={date} onPick={go} />
          {lookback.length > 0 && (
            <Card title="Rückblick" icon="clock">
              <ul className="space-y-3">
                {lookback.map((x) => {
                  const j = journal[x.d]
                  return (
                    <li key={x.label}>
                      <button onClick={() => go(x.d)} className="text-left">
                        <div className="text-xs font-medium text-slate-500">
                          {x.label} · {formatDay(x.d)}
                        </div>
                        <div className="line-clamp-3 text-sm">{j.highlight || j.answer || j.text}</div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
          <Card title="Suchen" icon="search">
            <TextInput value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Wort oder Name …" />
            {q.trim().length >= 2 && (
              <ul className="mt-3 space-y-2">
                {results.length === 0 && <li className="text-sm text-slate-500">Nichts gefunden.</li>}
                {results.map(([d, x]) => (
                  <li key={d}>
                    <button onClick={() => go(d)} className="text-left">
                      <div className="text-xs text-slate-500">{formatDay(d)}</div>
                      <div className="line-clamp-2 text-sm">{x.highlight || x.answer || x.text}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {days[date]?.mood == null && hasJournal(e) && <p className="mt-3 text-xs text-slate-500">Tipp: Mit der Stimmung im Eintrag zeigt der Kalender rechts deine Tage farbig.</p>}
    </div>
  )
}

/** Monatsübersicht: Tage mit Eintrag; Farbe = Stimmung (falls eingetragen). */
function MonthDots({ date, onPick }: { date: string; onPick: (d: string) => void }) {
  const journal = useLeben((s) => s.journal)
  const days = useLeben((s) => s.days)
  const [month, setMonth] = useState(date.slice(0, 7))
  const first = `${month}-01`
  const startPad = (parseISO(first).getDay() + 6) % 7
  const dim = new Date(parseISO(first).getFullYear(), parseISO(first).getMonth() + 1, 0).getDate()
  const today = todayISO()
  const shift = (n: number) => {
    const d = parseISO(first)
    setMonth(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1)).slice(0, 7))
  }
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <IconButton icon="chevronLeft" label="Voriger Monat" onClick={() => shift(-1)} />
        <span className="text-sm font-semibold">{formatMonth(first)}</span>
        <IconButton icon="chevronRight" label="Nächster Monat" onClick={() => month < today.slice(0, 7) && shift(1)} />
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">
        {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from({ length: startPad }, (_, i) => (
          <span key={`p${i}`} />
        ))}
        {Array.from({ length: dim }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, '0')}`
          const has = hasJournal(journal[d])
          const mood = days[d]?.mood
          const future = d > today
          return (
            <button
              key={d}
              disabled={future}
              onClick={() => onPick(d)}
              title={`${formatDay(d)}${has ? ' · Eintrag' : ''}${mood ? ` · ${MOODS[mood - 1].label}` : ''}`}
              className={cx(
                'relative flex aspect-square items-center justify-center rounded-lg text-xs',
                d === date ? 'ring-2 ring-slate-900 dark:ring-white' : '',
                future ? 'text-slate-300 dark:text-slate-700' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
              )}
              style={mood ? { background: `color-mix(in srgb, ${moodColor(mood)} 45%, transparent)` } : undefined}
            >
              {i + 1}
              {has && <span className="absolute bottom-0.5 size-1 rounded-full bg-slate-900 dark:bg-white" />}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[10px] text-slate-500">Punkt = Eintrag · Farbe = Stimmung ({MOODS[0].label} → {MOODS[4].label})</p>
    </Card>
  )
}
