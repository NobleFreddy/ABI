/**
 * Verbindung zu Supabase. URL und „publishable key“ sind absichtlich öffentlich –
 * was jemand lesen oder schreiben darf, entscheiden die Zugriffsregeln (RLS) in der Datenbank.
 */
import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = 'https://voqmnmuqvysfxqoorbfl.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_faT4239JtvmX7VpHEwuU3Q_sLxC08W2'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kompass-auth', detectSessionInUrl: false },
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
