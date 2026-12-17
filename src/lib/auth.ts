/** Anmeldung und eigenes Profil (Rolle, Rechte). */
import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import { setRememberMe, supabase } from './supabase'
import { loginEmail } from './username'
import type { PermissionId } from './permissions'

export interface Me {
  userId: string
  displayName: string
  email: string
  /** Benutzername (Mitglieder); leer beim Admin, der sich mit E-Mail anmeldet */
  username: string
  isAdmin: boolean
  active: boolean
  personId: string | null
  role: string | null
  permissions: string[]
}

export type AuthStatus = 'loading' | 'signedOut' | 'noAccess' | 'ready'

interface AuthState {
  status: AuthStatus
  session: Session | null
  me: Me | null
  /** Profil stammt aus dem Zwischenspeicher, weil der Server nicht erreichbar war */
  offline: boolean
}

export const useAuth = create<AuthState>(() => ({ status: 'loading', session: null, me: null, offline: false }))

const ME_CACHE = 'kompass-me'

function toMe(raw: Record<string, unknown>): Me {
  return {
    userId: String(raw.user_id),
    displayName: String(raw.display_name ?? ''),
    email: String(raw.email ?? ''),
    username: String(raw.username ?? ''),
    isAdmin: !!raw.is_admin,
    active: raw.active !== false,
    personId: (raw.person_id as string | null) ?? null,
    role: (raw.role as string | null) ?? null,
    permissions: Array.isArray(raw.permissions) ? (raw.permissions as string[]) : [],
  }
}

let inflight: { userId: string; p: Promise<void> } | null = null

/** Profil laden; gleichzeitige Aufrufe fürs selbe Konto teilen sich eine Anfrage. */
function loadMe(session: Session): Promise<void> {
  if (inflight?.userId === session.user.id) return inflight.p
  const p = doLoadMe(session).finally(() => {
    if (inflight?.p === p) inflight = null
  })
  inflight = { userId: session.user.id, p }
  return p
}

async function doLoadMe(session: Session) {
  try {
    const { data, error } = await supabase.rpc('kompass_me')
    if (error) throw error
    if (!data) {
      useAuth.setState({ status: 'noAccess', session, me: null, offline: false })
      return
    }
    const me = toMe(data as Record<string, unknown>)
    localStorage.setItem(ME_CACHE, JSON.stringify(me))
    useAuth.setState({ status: me.active ? 'ready' : 'noAccess', session, me, offline: false })
  } catch {
    // offline: zuletzt bekanntes Profil desselben Kontos verwenden
    try {
      const cached = JSON.parse(localStorage.getItem(ME_CACHE) ?? 'null') as Me | null
      if (cached && cached.userId === session.user.id) {
        useAuth.setState({ status: cached.active ? 'ready' : 'noAccess', session, me: cached, offline: true })
        return
      }
    } catch {
      /* kein Cache */
    }
    useAuth.setState({ status: 'noAccess', session, me: null, offline: true })
  }
}

let started = false
export function initAuth() {
  if (started) return
  started = true
  supabase.auth.onAuthStateChange((event, session) => {
    if (!session) {
      useAuth.setState({ status: 'signedOut', session: null, me: null, offline: false })
      return
    }
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
      const prev = useAuth.getState()
      if (event === 'SIGNED_IN' && prev.me?.userId === session.user.id && prev.status === 'ready') {
        useAuth.setState({ session })
        return
      }
      // nicht innerhalb des Callbacks auf Supabase warten (sonst blockiert die Bibliothek)
      setTimeout(() => loadMe(session), 0)
    } else useAuth.setState({ session })
  })
  // Wenn der Server wieder erreichbar ist, Profil auffrischen
  window.addEventListener('online', () => {
    const s = useAuth.getState()
    if (s.session && s.offline) loadMe(s.session)
  })
}

export async function refreshMe() {
  const s = useAuth.getState().session
  if (s) await loadMe(s)
}

/** Anmelden mit Benutzername (Mitglieder) oder E-Mail (Admin). */
export async function signIn(identifier: string, password: string, remember = true) {
  setRememberMe(remember)
  const { data, error } = await supabase.auth.signInWithPassword({ email: loginEmail(identifier), password })
  if (error || !data.session)
    throw new Error(error && /invalid/i.test(error.message) ? 'Benutzername oder Passwort stimmt nicht.' : 'Anmeldung gerade nicht möglich. Bitte später noch einmal versuchen.')
  await loadMe(data.session)
}

export async function signOut() {
  localStorage.removeItem(ME_CACHE)
  localStorage.removeItem('kompass-member-cache')
  await supabase.auth.signOut().catch(() => {})
  useAuth.setState({ status: 'signedOut', session: null, me: null, offline: false })
}

/** Darf das aktuelle Konto das? (Admin darf alles) */
export function can(me: Me | null, p: PermissionId) {
  return !!me && (me.isAdmin || me.permissions.includes(p))
}

export function useCan(p: PermissionId) {
  return useAuth((s) => can(s.me, p))
}
