/** Datenquelle der Mitglieder-Ansicht: freigegebene Auszüge + eigene Rückmeldungen (offline zwischengespeichert). */
import { createContext, useContext } from 'react'
import { create } from 'zustand'
import { supabase } from './supabase'
import type { PersonalKey, SharedKey } from './share'
import type { ResponseRow } from './publish'
import type { PermissionId } from './permissions'

export interface Snapshot {
  data: unknown
  updatedAt: string
}

export interface MemberData {
  shared: Partial<Record<SharedKey, Snapshot>>
  personal: Partial<Record<PersonalKey, Snapshot>>
  responses: ResponseRow[]
}

export type RespondValue = { status: 'ja' | 'nein' | 'vielleicht'; note?: string } | { done: boolean }

export interface MemberView extends MemberData {
  name: string
  role: string | null
  permissions: string[]
  /** Admin schaut sich die Ansicht nur an */
  preview: boolean
  loading: boolean
  error: string | null
  loadedAt: string | null
  refresh: () => void
  respond: (kind: 'rsvp' | 'task', target: string, value: RespondValue) => Promise<boolean>
}

export const MemberCtx = createContext<MemberView | null>(null)
export function useMember() {
  const v = useContext(MemberCtx)
  if (!v) throw new Error('useMember außerhalb der Mitglieder-Ansicht')
  return v
}
export const canView = (v: MemberView, p: PermissionId) => v.permissions.includes(p)

export function sharedOf<T>(v: MemberView, key: SharedKey): T | null {
  return (v.shared[key]?.data as T | undefined) ?? null
}
export function personalOf<T>(v: MemberView, key: PersonalKey): T | null {
  return (v.personal[key]?.data as T | undefined) ?? null
}
export function responseOf(v: MemberView, kind: 'rsvp' | 'task', target: string) {
  return v.responses.find((r) => r.kind === kind && r.target === target) ?? null
}

// ------------------------------------------------------------------ Laden (echte Mitglieder)

interface RemoteState extends MemberData {
  loading: boolean
  error: string | null
  loadedAt: string | null
}

const CACHE_KEY = 'kompass-member-cache'
const empty: MemberData = { shared: {}, personal: {}, responses: [] }

export const useMemberData = create<RemoteState>(() => ({ ...empty, loading: false, error: null, loadedAt: null }))

export function restoreMemberCache(userId: string) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
    if (c?.userId === userId) useMemberData.setState({ shared: c.shared ?? {}, personal: c.personal ?? {}, responses: c.responses ?? [], loadedAt: c.loadedAt ?? null })
    else useMemberData.setState({ ...empty, loadedAt: null })
  } catch {
    /* kein Cache */
  }
}

function saveCache(userId: string) {
  const s = useMemberData.getState()
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, shared: s.shared, personal: s.personal, responses: s.responses, loadedAt: s.loadedAt }))
  } catch {
    /* egal */
  }
}

export async function loadMemberData(userId: string) {
  useMemberData.setState({ loading: true })
  const [sh, pe, re] = await Promise.all([
    supabase.from('kompass_shared').select('key, data, updated_at'),
    supabase.from('kompass_shared_personal').select('key, data, updated_at'),
    supabase.from('kompass_responses').select('id, user_id, kind, target, value, updated_at').eq('user_id', userId),
  ])
  if (sh.error || pe.error || re.error) {
    useMemberData.setState({ loading: false, error: navigator.onLine === false ? 'Offline – du siehst den letzten Stand.' : 'Konnte nicht aktualisieren.' })
    return
  }
  const toMap = (rows: { key: string; data: unknown; updated_at: string }[]) => Object.fromEntries(rows.map((r) => [r.key, { data: r.data, updatedAt: r.updated_at }]))
  useMemberData.setState({
    shared: toMap(sh.data ?? []),
    personal: toMap(pe.data ?? []),
    responses: (re.data ?? []) as ResponseRow[],
    loading: false,
    error: null,
    loadedAt: new Date().toISOString(),
  })
  saveCache(userId)
}

export async function respondRemote(userId: string, kind: 'rsvp' | 'task', target: string, value: RespondValue) {
  const before = useMemberData.getState().responses
  const optimistic: ResponseRow = { id: `tmp-${target}`, user_id: userId, kind, target, value, updated_at: new Date().toISOString() }
  useMemberData.setState({ responses: [...before.filter((r) => !(r.kind === kind && r.target === target)), optimistic] })
  const { data, error } = await supabase
    .from('kompass_responses')
    .upsert({ user_id: userId, kind, target, value }, { onConflict: 'user_id,kind,target' })
    .select('id, user_id, kind, target, value, updated_at')
    .single()
  if (error || !data) {
    useMemberData.setState({ responses: before })
    return false
  }
  useMemberData.setState((s) => ({ responses: [...s.responses.filter((r) => !(r.kind === kind && r.target === target)), data as ResponseRow] }))
  saveCache(userId)
  return true
}

export function clearMemberData() {
  useMemberData.setState({ ...empty, loading: false, error: null, loadedAt: null })
}
