/**
 * Mitglieder melden sich mit Benutzernamen an. Supabase braucht intern trotzdem eine Adresse –
 * dafür gibt es eine nie benutzte: <benutzername>@mitglieder.noblefreddy.github.io (es geht nie Post raus).
 * Dieselben Regeln stehen in supabase/functions/kompass-auth und in der Datenbank (Check-Constraint).
 */
export const MEMBER_DOMAIN = 'mitglieder.noblefreddy.github.io'
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/

/** Beim Tippen: Kleinbuchstaben, Umlaute ausgeschrieben, Leerzeichen als Punkt, nur erlaubte Zeichen. */
export function cleanUsernameInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 30)
}

/** „Anna Müller“ → „anna.mueller“ – wie cleanUsernameInput, dazu ohne doppelte oder randständige Trennzeichen. */
export function normalizeUsername(raw: string): string {
  return cleanUsernameInput(raw.trim())
    .replace(/([._-])[._-]+/g, '$1')
    .replace(/^[._-]+/, '')
    .replace(/[._-]+$/, '')
}

export function usernameProblem(u: string): string | null {
  if (u.length < 3) return 'Mindestens 3 Zeichen.'
  if (!USERNAME_RE.test(u)) return 'Nur Buchstaben, Zahlen, Punkt, Minus und Unterstrich.'
  return null
}

/** Eingabe im Anmeldefeld → Adresse für Supabase. Mit @ = E-Mail (Admin), sonst Benutzername. */
export function loginEmail(identifier: string): string {
  const id = identifier.trim().toLowerCase()
  return id.includes('@') ? id : `${normalizeUsername(id)}@${MEMBER_DOMAIN}`
}

export const isMemberEmail = (email: string) => email.toLowerCase().endsWith(`@${MEMBER_DOMAIN}`)

/** Wie sich ein Konto anmeldet: Benutzername bei Mitgliedern, sonst die E-Mail. */
export const loginNameFromEmail = (email: string) => (isMemberEmail(email) ? email.split('@')[0] : email)
