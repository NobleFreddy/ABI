/** Live-Modus für den Konzerttag: große Anzeige von aktueller und nächster Nummer mit Zeitkontrolle. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ACT_KINDS, useKonzert } from '../../store/konzert'
import { useStufe } from '../../store/stufe'
import { runOfShow } from '../../lib/konzert'
import { formatClock } from '../../lib/dates'
import { Icon } from '../../components/Icon'
import { Button, EmptyState, cx } from '../../components/ui'

export function KonzertLive() {
  const info = useKonzert((s) => s.info)
  const acts = useKonzert((s) => s.acts)
  const live = useKonzert((s) => s.live)
  const setLive = useKonzert((s) => s.setLive)
  const people = useStufe((s) => s.people)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [])

  const run = runOfShow(acts, info.startTime)
  const idx = Math.min(live.index, Math.max(0, acts.length - 1))
  const cur = run.items[idx]
  const next = run.items[idx + 1]
  const actElapsed = live.running && live.actStartedAt ? (now - live.actStartedAt) / 1000 : 0
  const showElapsed = live.startedAt ? (now - live.startedAt) / 1000 : 0
  const planned = cur ? cur.act.durationMin * 60 : 0
  const over = actElapsed > planned
  // Verzug: tatsächliche Startzeit dieser Nummer vs. geplanter Versatz
  const delayMin = live.startedAt && live.actStartedAt && cur ? Math.round((live.actStartedAt - live.startedAt) / 60000 - cur.offset) : 0

  const go = (i: number) => {
    const n = Math.max(0, Math.min(acts.length - 1, i))
    setLive({ index: n, actStartedAt: live.running ? Date.now() : null })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        go(idx + 1)
      } else if (e.key === 'ArrowLeft') go(idx - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (acts.length === 0)
    return (
      <EmptyState icon="play" title="Noch kein Programm">
        <Link to="/konzert/programm" className="text-brand-600 hover:underline">
          Programm anlegen
        </Link>
        , dann läuft hier am Konzerttag die Ablaufanzeige.
      </EmptyState>
    )

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">Live-Modus</h1>
        {!live.running ? (
          <Button variant="primary" icon="play" onClick={() => setLive({ running: true, startedAt: live.startedAt ?? Date.now(), actStartedAt: Date.now() })}>
            {live.startedAt ? 'Weiter' : 'Konzert starten'}
          </Button>
        ) : (
          <Button icon="pause" onClick={() => setLive({ running: false })}>
            Pausieren
          </Button>
        )}
        <Button variant="ghost" icon="reset" onClick={() => setLive({ running: false, index: 0, startedAt: null, actStartedAt: null })}>
          Zurücksetzen
        </Button>
        <Button variant="ghost" icon="layers" onClick={() => document.documentElement.requestFullscreen?.()}>
          Vollbild
        </Button>
      </div>

      <div className="rounded-3xl bg-slate-900 p-6 text-white sm:p-10 dark:bg-black">
        <div className="flex items-center justify-between text-sm text-white/60">
          <span>
            Nummer {idx + 1} von {acts.length} · geplant {cur?.start}
          </span>
          <span className="tabular">Show läuft {formatClock(showElapsed)}</span>
        </div>
        <div className="mt-6 text-sm font-medium tracking-wider text-white/50 uppercase">Jetzt auf der Bühne</div>
        <div className="mt-1 text-4xl font-semibold tracking-tight sm:text-6xl">{cur?.act.title}</div>
        <div className="mt-2 text-white/70">
          {cur && ACT_KINDS[cur.act.kind]}
          {cur && cur.act.performers.length > 0 && ` · ${cur.act.performers.map((p) => people.find((x) => x.id === p)?.name).filter(Boolean).join(', ')}`}
        </div>
        <div className="mt-8 flex flex-wrap items-end gap-8">
          <div>
            <div className="text-xs text-white/50">Zeit in dieser Nummer</div>
            <div className={cx('tabular text-6xl font-semibold sm:text-7xl', over ? 'text-rose-400' : 'text-white')}>{formatClock(actElapsed)}</div>
            <div className="text-sm text-white/50">geplant {cur?.act.durationMin} min{over && ' – überzogen'}</div>
          </div>
          {live.startedAt && (
            <div>
              <div className="text-xs text-white/50">Zeitplan</div>
              <div className={cx('tabular text-3xl font-semibold', delayMin > 5 ? 'text-rose-400' : delayMin > 0 ? 'text-amber-300' : 'text-emerald-300')}>
                {delayMin > 0 ? `+${delayMin} min` : delayMin < 0 ? `${delayMin} min` : 'pünktlich'}
              </div>
            </div>
          )}
        </div>
        {cur?.act.tech && <div className="mt-6 rounded-xl bg-white/10 px-4 py-2 text-sm">Technik: {cur.act.tech}</div>}
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="rounded-2xl border border-slate-200/70 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="text-xs font-medium tracking-wider text-slate-500 uppercase">Als Nächstes · {next?.start ?? '—'}</div>
          <div className="mt-1 text-2xl font-semibold">{next ? next.act.title : 'Ende 🎉'}</div>
          {next && (
            <div className="mt-1 text-sm text-slate-500">
              {ACT_KINDS[next.act.kind]}
              {cur && cur.act.changeoverMin > 0 && ` · ${cur.act.changeoverMin} min Umbau`}
              {next.act.tech && ` · ${next.act.tech}`}
            </div>
          )}
        </div>
        <div className="no-print flex gap-2 sm:flex-col">
          <Button size="lg" icon="chevronLeft" disabled={idx === 0} onClick={() => go(idx - 1)}>
            Zurück
          </Button>
          <Button size="lg" variant="primary" disabled={idx >= acts.length - 1} onClick={() => go(idx + 1)}>
            Nächste <Icon name="chevronRight" className="size-4" />
          </Button>
        </div>
      </div>

      <ol className="rounded-2xl border border-slate-200/70 bg-white p-2 text-sm dark:border-slate-800 dark:bg-slate-900/70">
        {run.items.map((it, i) => (
          <li key={it.act.id}>
            <button
              onClick={() => go(i)}
              className={cx(
                'flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left',
                i === idx ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : i < idx ? 'text-slate-400' : 'hover:bg-slate-50 dark:hover:bg-slate-800',
              )}
            >
              <span className="tabular w-12 text-xs opacity-70">{it.start}</span>
              <span className="flex-1 truncate">{it.act.title}</span>
              <span className="tabular text-xs opacity-60">{it.act.durationMin} min</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="no-print text-xs text-slate-500">Tastatur: → oder Leertaste = nächste Nummer, ← = zurück. Läuft auch auf dem Handy oder Tablet hinter der Bühne.</p>
    </div>
  )
}
