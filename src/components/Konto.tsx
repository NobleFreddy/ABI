/** Admin: Cloud-Status, Konto, Abmelden und Konflikt-Dialog beim ersten Abgleich. */
import { useState } from 'react'
import { create } from 'zustand'
import { Icon } from './Icon'
import { Button, Callout, Modal, cx } from './ui'
import { AREA_LABELS, clearLocalData, flushCloud, resolveConflict, stopCloud, syncNow, useCloud, type CloudStatus } from '../lib/cloud'
import { stopAdmin } from '../lib/publish'
import { signOut, useAuth } from '../lib/auth'
import { downloadBackup } from '../lib/backup'

const useLogout = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }))
export const openLogout = () => useLogout.getState().set(true)

function ago(iso: string | null) {
  if (!iso) return ''
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return min < 1 ? 'gerade eben' : min < 60 ? `vor ${min} Min.` : `vor ${Math.round(min / 60)} Std.`
}

export function cloudText(status: CloudStatus, pending: number, lastSyncAt: string | null) {
  switch (status) {
    case 'starting':
      return 'Verbinde mit der Cloud …'
    case 'saving':
      return 'Wird gespeichert …'
    case 'offline':
      return pending ? `Offline – ${pending} Bereich${pending === 1 ? '' : 'e'} werden nachgeholt` : 'Offline – alles gesichert'
    case 'error':
      return 'Cloud gerade nicht erreichbar'
    case 'conflict':
      return 'Bitte Datenstand wählen'
    case 'idle':
      return pending ? 'Änderungen werden gleich gespeichert' : `In der Cloud gesichert${lastSyncAt ? ` · ${ago(lastSyncAt)}` : ''}`
    default:
      return 'Cloud aus'
  }
}

/** Kompakte Anzeige unten in der Seitenleiste. */
export function AccountMini() {
  const me = useAuth((s) => s.me)
  const { status, pending, lastSyncAt } = useCloud()
  const ok = status === 'idle' && !pending
  const warn = status === 'error' || status === 'conflict'
  return (
    <div className="rounded-xl border border-slate-200/70 px-2.5 py-2 dark:border-slate-800">
      <button onClick={() => void syncNow()} className="flex w-full items-center gap-2 text-left text-[11px] text-slate-500" title="Jetzt abgleichen">
        <Icon name="upload" className={cx('size-4 shrink-0', ok ? 'text-emerald-500' : warn ? 'text-amber-500' : 'text-slate-400', status === 'saving' && 'animate-pulse')} />
        <span className="min-w-0 flex-1 leading-snug">{cloudText(status, pending, lastSyncAt)}</span>
      </button>
      <div className="mt-1.5 flex items-center gap-2 border-t border-slate-100 pt-1.5 dark:border-slate-800">
        <Icon name="user" className="size-4 shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{me?.displayName || 'Admin'}</span>
        <button onClick={openLogout} className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-900/[0.05] hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white">
          Abmelden
        </button>
      </div>
    </div>
  )
}

export function LogoutDialog() {
  const { open, set } = useLogout()
  const [busy, setBusy] = useState(false)
  const [unsynced, setUnsynced] = useState(false)
  const close = () => {
    set(false)
    setUnsynced(false)
  }
  const go = async (keep: boolean, force = false) => {
    setBusy(true)
    const flushed = await flushCloud()
    if (!flushed && !force) {
      setUnsynced(true)
      setBusy(false)
      return
    }
    stopAdmin()
    stopCloud()
    await signOut()
    if (!keep) {
      clearLocalData()
      window.location.reload()
    }
    setBusy(false)
    close()
  }
  return (
    <Modal open={open} onClose={close} title="Abmelden">
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">Deine Daten sind in der Cloud gesichert. Sollen sie auch auf diesem Gerät bleiben?</p>
        {unsynced && (
          <Callout tone="amber" icon="alert">
            Nicht alles konnte hochgeladen werden (offline?). Wenn du die Daten jetzt vom Gerät entfernst, gehen die letzten Änderungen verloren. „Behalten“ ist sicher.
          </Callout>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            disabled={busy}
            onClick={() => go(true, unsynced)}
            className="rounded-xl border border-slate-200 p-3 text-left hover:border-brand-500 disabled:opacity-50 dark:border-slate-700"
          >
            <div className="text-sm font-semibold">Behalten</div>
            <div className="text-xs text-slate-500">Mein Gerät – nach dem Anmelden geht es sofort weiter, auch offline.</div>
          </button>
          <button
            disabled={busy}
            onClick={() => go(false, unsynced)}
            className={cx('rounded-xl border p-3 text-left disabled:opacity-50', unsynced ? 'border-rose-300 dark:border-rose-900' : 'border-slate-200 hover:border-brand-500 dark:border-slate-700')}
          >
            <div className="text-sm font-semibold">Vom Gerät entfernen</div>
            <div className="text-xs text-slate-500">Fremdes oder geteiltes Gerät – lokal wird alles gelöscht, die Cloud behält es.</div>
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Beim ersten Abgleich: lokaler Stand und Cloud-Stand unterscheiden sich. */
export function CloudConflictDialog() {
  const conflict = useCloud((s) => s.conflict)
  const [busy, setBusy] = useState<null | 'cloud' | 'local'>(null)
  const [downloaded, setDownloaded] = useState(false)
  if (!conflict?.length) return null
  const choose = async (c: 'cloud' | 'local') => {
    setBusy(c)
    await resolveConflict(c)
    setBusy(null)
  }
  return (
    <Modal open onClose={() => {}} title="Welcher Stand soll gelten?">
      <div className="space-y-4 text-sm">
        <p className="text-slate-600 dark:text-slate-300">Auf diesem Gerät und in der Cloud liegen unterschiedliche Daten für:</p>
        <ul className="list-inside list-disc text-slate-700 dark:text-slate-200">
          {conflict.map((k) => (
            <li key={k}>{AREA_LABELS[k]}</li>
          ))}
        </ul>
        <Callout tone="blue" icon="shield">
          Tipp: Lade vorher eine Sicherung dieses Geräts herunter – dann geht garantiert nichts verloren.
        </Callout>
        <Button
          icon="download"
          onClick={() => {
            downloadBackup()
            setDownloaded(true)
          }}
        >
          {downloaded ? 'Sicherung heruntergeladen ✓' : 'Sicherung herunterladen'}
        </Button>
        <div className="grid gap-2 sm:grid-cols-2">
          <button disabled={!!busy} onClick={() => choose('cloud')} className="rounded-xl border border-slate-200 p-3 text-left hover:border-brand-500 disabled:opacity-50 dark:border-slate-700">
            <div className="font-semibold">{busy === 'cloud' ? 'Übernehme …' : 'Cloud-Stand übernehmen'}</div>
            <div className="text-xs text-slate-500">Ersetzt die Daten auf diesem Gerät durch den Stand der anderen Geräte.</div>
          </button>
          <button disabled={!!busy} onClick={() => choose('local')} className="rounded-xl border border-slate-200 p-3 text-left hover:border-brand-500 disabled:opacity-50 dark:border-slate-700">
            <div className="font-semibold">{busy === 'local' ? 'Lade hoch …' : 'Dieses Gerät hochladen'}</div>
            <div className="text-xs text-slate-500">Dieser Stand ersetzt den Cloud-Stand und gilt dann für alle Geräte.</div>
          </button>
        </div>
      </div>
    </Modal>
  )
}
