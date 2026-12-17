/**
 * Admin-Seite der Freigaben: baut aus den eigenen Daten die Auszüge für Mitglieder (share.ts),
 * lädt nur Geänderte hoch, holt Mitglieder und Rückmeldungen (Zusagen, erledigte Aufgaben)
 * und spielt erledigte Aufgaben in die eigene Aufgabenliste ein.
 */
import { create } from 'zustand'
import { supabase } from './supabase'
import { useCloud } from './cloud'
import { buildPersonal, buildShared, PERSONAL_KEYS, SHARED_KEYS, type PersonalKey, type SharedKey, type SourceData } from './share'
import { stableStringify } from './stable'
import { useKonzert } from '../store/konzert'
import { useCore } from '../store/core'
import { useStufe } from '../store/stufe'

export interface MemberRow {
  user_id: string
  display_name: string
  email: string
  username: string | null
  is_admin: boolean
  role_id: string | null
  extra_permissions: string[]
  person_id: string | null
  active: boolean
  created_at: string
  last_seen_at: string | null
}

export interface RoleRow {
  id: string
  name: string
  description: string
  permissions: string[]
  sort: number
}

export interface InviteRow {
  id: string
  token: string
  label: string
  role_id: string | null
  person_id: string | null
  max_uses: number | null
  uses: number
  expires_at: string | null
  revoked: boolean
  created_at: string
}

export interface ResponseRow {
  id: string
  user_id: string
  kind: 'rsvp' | 'task'
  target: string
  value: { status?: 'ja' | 'nein' | 'vielleicht'; note?: string; done?: boolean }
  updated_at: string
}

interface AdminState {
  members: MemberRow[]
  roles: RoleRow[]
  invites: InviteRow[]
  responses: ResponseRow[]
  loaded: boolean
  loadError: string | null
  publishing: boolean
  publishedAt: string | null
  publishError: string | null
}

export const useAdmin = create<AdminState>(() => ({
  members: [],
  roles: [],
  invites: [],
  responses: [],
  loaded: false,
  loadError: null,
  publishing: false,
  publishedAt: null,
  publishError: null,
}))

export function sourceData(): SourceData {
  const k = useKonzert.getState()
  return {
    konzert: { info: k.info, acts: k.acts, rehearsals: k.rehearsals, material: k.material },
    tasks: useCore.getState().tasks,
    people: useStufe.getState().people,
  }
}

// ------------------------------------------------------------------ Mitglieder, Rollen, Einladungen, Rückmeldungen

export async function refreshAdmin() {
  const [m, r, i, resp] = await Promise.all([
    supabase.from('kompass_members').select('*').order('created_at'),
    supabase.from('kompass_roles').select('id, name, description, permissions, sort').order('sort').order('name'),
    supabase.from('kompass_invites').select('*').order('created_at', { ascending: false }),
    supabase.from('kompass_responses').select('id, user_id, kind, target, value, updated_at'),
  ])
  const err = m.error ?? r.error ?? i.error ?? resp.error
  if (err) {
    useAdmin.setState({ loadError: 'Mitgliederdaten konnten nicht geladen werden.' })
    return false
  }
  useAdmin.setState({
    members: (m.data ?? []) as MemberRow[],
    roles: (r.data ?? []) as RoleRow[],
    invites: (i.data ?? []) as InviteRow[],
    responses: (resp.data ?? []) as ResponseRow[],
    loaded: true,
    loadError: null,
  })
  const cloud = useCloud.getState()
  // erst nach dem Cloud-Abgleich – sonst fehlen auf einem frischen Gerät die Aufgaben
  if (cloud.ready && !cloud.conflict?.includes('core')) await applyTaskResponses()
  return true
}

/** „Erledigt“-Meldungen von Mitgliedern in die Aufgabenliste übernehmen und danach löschen. */
async function applyTaskResponses() {
  const { responses, members } = useAdmin.getState()
  const taskResps = responses.filter((r) => r.kind === 'task')
  if (!taskResps.length) return
  const core = useCore.getState()
  const done: string[] = []
  for (const r of taskResps) {
    const person = members.find((m) => m.user_id === r.user_id)?.person_id
    const task = core.tasks.find((t) => t.id === r.target)
    if (task && person && task.area === 'konzert' && task.assigneeId === person) {
      const want = r.value.done === true
      if ((task.status === 'done') !== want) core.setTaskStatus(task.id, want ? 'done' : 'todo')
    }
    done.push(r.id)
  }
  const { error } = await supabase.from('kompass_responses').delete().in('id', done)
  if (!error) useAdmin.setState((s) => ({ responses: s.responses.filter((r) => !done.includes(r.id)) }))
}

// ------------------------------------------------------------------ Veröffentlichen

const PUB_KEY = 'kompass-published'

function hash(s: string) {
  // cyrb53 – reicht, um unveränderte Auszüge zu erkennen
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

function loadHashes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PUB_KEY) ?? '{}')
  } catch {
    return {}
  }
}

let firstPublish = true
let pubRunning = false
let pubAgain = false

/** Freigaben aktualisieren. Läuft erst, wenn der Cloud-Abgleich durch ist (sonst würden leere Geräte leere Freigaben schreiben). */
export async function publishNow(force = false): Promise<boolean> {
  const cloud = useCloud.getState()
  if (!cloud.ready || cloud.conflict?.some((k) => k === 'konzert' || k === 'core' || k === 'stufe')) return false
  if (pubRunning) {
    pubAgain = true
    return false
  }
  pubRunning = true
  useAdmin.setState({ publishing: true })
  try {
    if (!useAdmin.getState().loaded) await refreshAdmin()
    const doForce = force || firstPublish
    const src = sourceData()
    const hashes = doForce ? {} : loadHashes()
    const next: Record<string, string> = {}

    const shared = buildShared(src)
    for (const key of Object.keys(SHARED_KEYS) as SharedKey[]) {
      const h = hash(stableStringify(shared[key]))
      next[`s:${key}`] = h
      if (hashes[`s:${key}`] === h) continue
      const { error } = await supabase.from('kompass_shared').upsert({ key, permission: SHARED_KEYS[key], data: shared[key] })
      if (error) throw error
    }

    const pids = [...new Set(useAdmin.getState().members.filter((m) => m.active && m.person_id && !m.is_admin).map((m) => m.person_id as string))]
    for (const pid of pids) {
      const personal = buildPersonal(src, pid)
      for (const key of Object.keys(PERSONAL_KEYS) as PersonalKey[]) {
        const id = `p:${pid}:${key}`
        const h = hash(stableStringify(personal[key]))
        next[id] = h
        if (hashes[id] === h) continue
        const { error } = await supabase.from('kompass_shared_personal').upsert({ person_id: pid, key, permission: PERSONAL_KEYS[key], data: personal[key] })
        if (error) throw error
      }
    }
    // Auszüge von Personen, die mit niemandem mehr verknüpft sind, entfernen
    const del = pids.length
      ? supabase.from('kompass_shared_personal').delete().not('person_id', 'in', `(${pids.map((p) => `"${p.replace(/"/g, '')}"`).join(',')})`)
      : supabase.from('kompass_shared_personal').delete().neq('person_id', '')
    const { error: delErr } = await del
    if (delErr) throw delErr

    localStorage.setItem(PUB_KEY, JSON.stringify(next))
    firstPublish = false
    useAdmin.setState({ publishedAt: new Date().toISOString(), publishError: null })
    return true
  } catch {
    useAdmin.setState({ publishError: 'Freigaben konnten nicht aktualisiert werden – neuer Versuch folgt.' })
    schedulePublish(30000)
    return false
  } finally {
    pubRunning = false
    useAdmin.setState({ publishing: false })
    if (pubAgain) {
      pubAgain = false
      schedulePublish(500)
    }
  }
}

let pubTimer: ReturnType<typeof setTimeout> | null = null
export function schedulePublish(ms = 3000) {
  if (pubTimer) clearTimeout(pubTimer)
  pubTimer = setTimeout(() => void publishNow(), ms)
}

// ------------------------------------------------------------------ Start/Stopp (nur Admin)

let unsubs: (() => void)[] = []
let poll: ReturnType<typeof setInterval> | null = null
const onFocus = () => {
  if (document.visibilityState === 'visible') void refreshAdmin()
}

export function startAdmin() {
  stopAdmin()
  firstPublish = true
  unsubs.push(useKonzert.subscribe(() => schedulePublish()))
  unsubs.push(useCore.subscribe(() => schedulePublish()))
  unsubs.push(useStufe.subscribe(() => schedulePublish()))
  unsubs.push(
    useCloud.subscribe((s, prev) => {
      if (s.ready && !prev.ready) {
        schedulePublish(200)
        void refreshAdmin()
      }
      if (prev.conflict && !s.conflict) schedulePublish(200)
    }),
  )
  if (useCloud.getState().ready) schedulePublish(200)
  void refreshAdmin()
  poll = setInterval(() => void refreshAdmin(), 60000)
  document.addEventListener('visibilitychange', onFocus)
}

export function stopAdmin() {
  unsubs.forEach((u) => u())
  unsubs = []
  if (poll) clearInterval(poll)
  if (pubTimer) clearTimeout(pubTimer)
  poll = pubTimer = null
  document.removeEventListener('visibilitychange', onFocus)
  useAdmin.setState({ members: [], roles: [], invites: [], responses: [], loaded: false })
}
