/**
 * Verbindung zu Supabase. URL und „publishable key“ sind absichtlich öffentlich –
 * was jemand lesen oder schreiben darf, entscheiden die Zugriffsregeln (RLS) in der Datenbank.
 */
import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = 'https://voqmnmuqvysfxqoorbfl.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_faT4239JtvmX7VpHEwuU3Q_sLxC08W2'

// ------------------------------------------------ „Angemeldet bleiben“
// An: Die Sitzung bleibt gespeichert, bis man sich abmeldet (Supabase verlängert sie selbst).
// Aus: Ein Sitzungs-Cookie merkt sich, dass der Browser seit der Anmeldung offen ist. Ist es beim
// nächsten Start weg (Browser geschlossen), wird die gespeicherte Sitzung verworfen – in allen Tabs gleich.
const AUTH_KEY = 'kompass-auth'
const REMEMBER_KEY = 'kompass-remember'
const ALIVE_COOKIE = 'kompass_alive'

export const rememberMe = () => localStorage.getItem(REMEMBER_KEY) !== '0'
export const setRememberMe = (on: boolean) => localStorage.setItem(REMEMBER_KEY, on ? '1' : '0')

const browserStillOpen = () => document.cookie.split(';').some((c) => c.trim().startsWith(`${ALIVE_COOKIE}=`))
if (!rememberMe() && !browserStillOpen()) {
  for (const k of Object.keys(localStorage)) if (k.startsWith(AUTH_KEY)) localStorage.removeItem(k)
  localStorage.removeItem('kompass-me')
  localStorage.removeItem('kompass-member-cache')
}
document.cookie = `${ALIVE_COOKIE}=1; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY, detectSessionInUrl: false },
})

/** Edge Function „kompass-auth“ aufrufen; wirft einen Fehler mit verständlicher Meldung. */
export async function callAuthFunction<T = { ok: true }>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('kompass-auth', { body })
  if (error) {
    let msg = 'Keine Verbindung zum Server. Bitte später noch einmal versuchen.'
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      } catch {
        /* keine JSON-Antwort */
      }
    }
    throw new Error(msg)
  }
  return data as T
}

/** Link zu einer Seite der App (HashRouter), passend für lokal und GitHub Pages. */
export function appLink(path: string) {
  const base = window.location.href.split('#')[0]
  return `${base}#${path.startsWith('/') ? path : `/${path}`}`
}

/** Zufälliges Token für Einladungslinks (URL-sicher). */
export function randomToken(bytes = 18) {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
