/**
 * Cloud-Abgleich für den Admin: jeder Bereich (Abi, Aufgaben/Kalender, Stufe, Konzert, Schule, Ich)
 * liegt als ein JSON-Dokument in kompass_documents – lesbar nur für das Admin-Konto.
 * Lokal bleibt alles in localStorage (offline nutzbar); Änderungen werden nach ~2 s hochgeladen,
 * neuere Stände anderer Geräte beim Fokus, alle 60 s und nach dem Wiederverbinden geholt.
 */
import { create } from 'zustand'
import { supabase } from './supabase'
import { AREA_KEYS, AREA_STORAGE_KEYS, LOCAL_AT_START, type AreaKey } from './presence'
import { newer, planArea } from './syncplan'
export { planArea } from './syncplan'
import { useStore, pickData } from '../store/store'
import type { AppData } from '../store/types'
import { useCore, pickCore, type CoreData } from '../store/core'
import { useStufe, pickStufe, type StufeData } from '../store/stufe'
import { useKonzert, pickKonzert, type KonzertData } from '../store/konzert'
import { useSchule, pickSchule, type SchuleData } from '../store/schule'
import { useLeben, pickLeben, type LebenData } from '../store/leben'

export const AREA_LABELS: Record<AreaKey, string> = {
  abi: 'Abi',
  core: 'Kalender & Aufgaben',
  stufe: 'Stufenliste',
  konzert: 'Abikonzert',
  schule: 'Schule',
  leben: 'Ich (Gewohnheiten, Journal, Notizen)',
}

interface Adapter {
  get: () => Record<string, unknown>
  apply: (d: unknown) => void
  subscribe: (fn: () => void) => () => void
}

const ADAPTERS: Record<AreaKey, Adapter> = {
  abi: {
    get: () => pickData(useStore.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useStore.getState().replaceAll(d as AppData),
    subscribe: (fn) => useStore.subscribe(fn),
  },
  core: {
    get: () => pickCore(useCore.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useCore.getState().replaceAll(d as CoreData),
    subscribe: (fn) => useCore.subscribe(fn),
  },
  stufe: {
    get: () => pickStufe(useStufe.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useStufe.getState().replaceAll(d as StufeData),
    subscribe: (fn) => useStufe.subscribe(fn),
  },
  konzert: {
    get: () => pickKonzert(useKonzert.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useKonzert.getState().replaceAll(d as KonzertData),
    subscribe: (fn) => useKonzert.subscribe(fn),
  },
  schule: {
    get: () => pickSchule(useSchule.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useSchule.getState().replaceAll(d as SchuleData),
    subscribe: (fn) => useSchule.subscribe(fn),
  },
  leben: {
    get: () => pickLeben(useLeben.getState()) as unknown as Record<string, unknown>,
    apply: (d) => useLeben.getState().replaceAll(d as LebenData),
    subscribe: (fn) => useLeben.subscribe(fn),
  },
}

// ------------------------------------------------------------------ Zustand

export type CloudStatus = 'off' | 'starting' | 'idle' | 'saving' | 'offline' | 'error' | 'conflict'

interface CloudState {
  status: CloudStatus
  lastSyncAt: string | null
  error: string | null
  conflict: AreaKey[] | null
  pending: number
  /** erster Abgleich ist durch (Voraussetzung fürs Veröffentlichen der Freigaben) */
  ready: boolean
}

export const useCloud = create<CloudState>(() => ({ status: 'off', lastSyncAt: null, error: null, conflict: null, pending: 0, ready: false }))

interface Meta {
  userId: string | null
  areas: Partial<Record<AreaKey, { syncedAt: string | null; dirty: boolean }>>
}
const META_KEY = 'kompass-sync'

function loadMeta(): Meta {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null')
    if (m && typeof m === 'object' && m.areas) return m as Meta
  } catch {
    /* neu anfangen */
  }
  return { userId: null, areas: {} }
}

let meta: Meta = { userId: null, areas: {} }
const saveMeta = () => {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    /* Speicher voll – egal, Abgleich läuft weiter */
  }
  useCloud.setState({ pending: AREA_KEYS.filter((k) => meta.areas[k]?.dirty).length })
}

let userId: string | null = null
let applying = false
let running = false
let again = false
let unsubs: (() => void)[] = []
let pushTimer: ReturnType<typeof setTimeout> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
const version: Record<AreaKey, number> = { abi: 0, core: 0, stufe: 0, konzert: 0, schule: 0, leben: 0 }
const lastPicked: Partial<Record<AreaKey, Record<string, unknown>>> = {}

/** flacher Vergleich: Stores behalten Referenzen unveränderter Teile */
function shallowSame(a: Record<string, unknown> | undefined, b: Record<string, unknown>) {
  if (!a) return false
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => a[k] === b[k])
}

function onLocalChange(k: AreaKey) {
  const next = ADAPTERS[k].get()
  if (applying) {
    lastPicked[k] = next
    return
  }
  if (shallowSame(lastPicked[k], next)) return
  lastPicked[k] = next
  version[k]++
  meta.areas[k] = { syncedAt: meta.areas[k]?.syncedAt ?? null, dirty: true }
  saveMeta()
  schedule(2000)
}

function schedule(ms: number) {
  if (!userId) return
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => void syncNow(), ms)
}

function failed(e: unknown) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  useCloud.setState({
    status: offline ? 'offline' : 'error',
    error: offline ? null : e instanceof Error ? e.message : 'Cloud nicht erreichbar',
  })
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => void syncNow(), 30000)
}

function applyCloud(k: AreaKey, data: unknown, updatedAt: string) {
  applying = true
  try {
    ADAPTERS[k].apply(data)
  } finally {
    applying = false
  }
  lastPicked[k] = ADAPTERS[k].get()
  meta.areas[k] = { syncedAt: updatedAt, dirty: false }
}

/** Abgleich: neuere Cloud-Stände holen, lokale Änderungen hochladen, Konflikte melden. */
export async function syncNow(): Promise<boolean> {
  if (!userId) return false
  if (running) {
    again = true
    return false
  }
  running = true
  const uid = userId
  try {
    const { data: heads, error } = await supabase.from('kompass_documents').select('key, updated_at').eq('owner', uid)
    if (error) throw error
    if (uid !== userId) return false
    const headOf = Object.fromEntries((heads ?? []).map((h) => [h.key, h.updated_at as string])) as Partial<Record<AreaKey, string>>

    const need = AREA_KEYS.filter((k) => {
      const m = meta.areas[k]
      const ct = headOf[k]
      return !!ct && (!m || newer(ct, m.syncedAt))
    })
    const docs: Partial<Record<AreaKey, { data: unknown; updated_at: string }>> = {}
    if (need.length) {
      const { data, error: e2 } = await supabase.from('kompass_documents').select('key, data, updated_at').eq('owner', uid).in('key', need)
      if (e2) throw e2
      for (const d of data ?? []) docs[d.key as AreaKey] = { data: d.data, updated_at: d.updated_at }
    }
    if (uid !== userId) return false

    const conflicts: AreaKey[] = []
    for (const k of AREA_KEYS) {
      const m = meta.areas[k]
      const doc = docs[k]
      const head = doc?.updated_at ?? headOf[k]
      const action = planArea({
        known: !!m,
        syncedAt: m?.syncedAt ?? null,
        dirty: !!m?.dirty,
        localPresent: !!LOCAL_AT_START[k],
        cloud: head ? { updatedAt: head, data: doc?.data } : null,
        local: ADAPTERS[k].get(),
      })
      if (action === 'download' && doc) applyCloud(k, doc.data, doc.updated_at)
      else if (action === 'synced' && head) meta.areas[k] = { syncedAt: head, dirty: false }
      else if (action === 'upload') meta.areas[k] = { syncedAt: m?.syncedAt ?? null, dirty: true }
      else if (action === 'none' && !m) meta.areas[k] = { syncedAt: null, dirty: false }
      else if (action === 'conflict') conflicts.push(k)
    }
    saveMeta()

    // hochladen (außer Bereichen im Konflikt)
    const toPush = AREA_KEYS.filter((k) => meta.areas[k]?.dirty && !conflicts.includes(k))
    if (toPush.length) useCloud.setState({ status: 'saving' })
    for (const k of toPush) {
      const v = version[k]
      const { data: row, error: e3 } = await supabase
        .from('kompass_documents')
        .upsert({ owner: uid, key: k, data: ADAPTERS[k].get() }, { onConflict: 'owner,key' })
        .select('updated_at')
        .single()
      if (e3) throw e3
      if (uid !== userId) return false
      meta.areas[k] = { syncedAt: row.updated_at as string, dirty: version[k] !== v }
      saveMeta()
    }

    useCloud.setState({
      status: conflicts.length ? 'conflict' : 'idle',
      conflict: conflicts.length ? conflicts : null,
      error: null,
      lastSyncAt: new Date().toISOString(),
      ready: true,
    })
    return true
  } catch (e) {
    failed(e)
    return false
  } finally {
    running = false
    if (again) {
      again = false
      schedule(300)
    }
  }
}

/** Konflikt lösen: Cloud-Stand übernehmen oder den Stand dieses Geräts hochladen. */
export async function resolveConflict(choice: 'cloud' | 'local') {
  const areas = useCloud.getState().conflict ?? []
  if (!userId || !areas.length) return
  if (choice === 'cloud') {
    const { data, error } = await supabase.from('kompass_documents').select('key, data, updated_at').eq('owner', userId).in('key', areas)
    if (error) return failed(error)
    for (const d of data ?? []) applyCloud(d.key as AreaKey, d.data, d.updated_at)
  } else {
    // als „schon gesehen“ markieren, damit der Upload den Cloud-Stand ersetzt
    const { data, error } = await supabase.from('kompass_documents').select('key, updated_at').eq('owner', userId).in('key', areas)
    if (error) return failed(error)
    for (const d of data ?? []) meta.areas[d.key as AreaKey] = { syncedAt: d.updated_at, dirty: true }
  }
  saveMeta()
  useCloud.setState({ conflict: null, status: 'idle' })
  await syncNow()
}

const onFocus = () => {
  if (document.visibilityState === 'visible') schedule(200)
}
const onOnline = () => schedule(200)

export function startCloud(uid: string) {
  if (userId === uid) return
  stopCloud()
  userId = uid
  meta = loadMeta()
  if (meta.userId !== uid) meta = { userId: uid, areas: {} }
  saveMeta()
  useCloud.setState({ status: 'starting', error: null, conflict: null, ready: false })
  for (const k of AREA_KEYS) {
    lastPicked[k] = ADAPTERS[k].get()
    unsubs.push(ADAPTERS[k].subscribe(() => onLocalChange(k)))
  }
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onFocus)
  window.addEventListener('online', onOnline)
  pollTimer = setInterval(() => void syncNow(), 60000)
  void syncNow()
}

export function stopCloud() {
  unsubs.forEach((u) => u())
  unsubs = []
  if (pushTimer) clearTimeout(pushTimer)
  if (pollTimer) clearInterval(pollTimer)
  if (retryTimer) clearTimeout(retryTimer)
  pushTimer = pollTimer = retryTimer = null
  window.removeEventListener('focus', onFocus)
  document.removeEventListener('visibilitychange', onFocus)
  window.removeEventListener('online', onOnline)
  userId = null
  useCloud.setState({ status: 'off', conflict: null, ready: false })
}

/** Vor dem Abmelden: alles Offene hochladen. true = nichts mehr offen. */
export async function flushCloud() {
  if (!userId) return true
  if (pushTimer) clearTimeout(pushTimer)
  await syncNow()
  return useCloud.getState().pending === 0 && !useCloud.getState().conflict
}

/** Alle Kompass-Daten von diesem Gerät entfernen (die Cloud behält sie). */
export function clearLocalData() {
  for (const k of AREA_KEYS) localStorage.removeItem(AREA_STORAGE_KEYS[k])
  for (const k of [META_KEY, 'kompass-published', 'kompass-applied', 'kompass-me', 'kompass-member-cache']) localStorage.removeItem(k)
}
