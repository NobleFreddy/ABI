// Kompass: Konten anlegen über Einladungslinks (Benutzername + Passwort), einmalige Admin-Einrichtung,
// Admin setzt Passwörter und entfernt Mitglieder.
// Läuft mit der Service-Rolle; prüft selbst, wer was darf (verify_jwt = false, weil Eingeladene noch kein Konto haben).
import { createClient } from 'npm:@supabase/supabase-js@2'

const URL_ = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const fail = (error: string, status = 400) => json({ ok: false, error }, status)

async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

// Mitglieder: Benutzername statt E-Mail. Gleiche Regeln wie src/lib/username.ts und die Datenbank.
// Intern bekommt jedes Mitgliedskonto die nie benutzte Adresse <benutzername>@mitglieder.noblefreddy.github.io.
const MEMBER_DOMAIN = 'mitglieder.noblefreddy.github.io'
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/
function normalizeUsername(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/([._-])[._-]+/g, '$1')
    .replace(/^[._-]+/, '')
    .slice(0, 30)
    .replace(/[._-]+$/, '')
}

type MemberUser = { id: string; created: boolean } | { error: string; status: number }

/** Mitgliedskonto anlegen. Lehnt Supabase Auth die interne Adresse ab, wird es direkt in der Datenbank angelegt. */
async function createMemberUser(username: string, password: string, name: string): Promise<MemberUser> {
  const email = `${username}@${MEMBER_DOMAIN}`
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, username },
    app_metadata: { created_by: 'kompass' },
  })
  if (data?.user) {
    console.log('mitglied angelegt (auth)')
    return { id: data.user.id, created: true }
  }
  const code = (error as { code?: string } | null)?.code ?? ''
  const msg = error?.message ?? ''
  if (code === 'email_exists' || /already|registered|exists/i.test(msg)) {
    // dieselbe Person tritt mit ihrem alten Passwort wieder bei
    const anon = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: s } = await anon.auth.signInWithPassword({ email, password })
    if (s?.user) return { id: s.user.id, created: false }
    return { error: 'Diesen Benutzernamen gibt es schon – bitte einen anderen wählen.', status: 409 }
  }
  const { data: id, error: e2 } = await admin.rpc('kompass_create_member_user', { p_email: email, p_password: password, p_name: name, p_username: username })
  if (id) {
    console.log('mitglied angelegt (sql), auth sagte:', code || msg)
    return { id: id as string, created: true }
  }
  console.error('mitglied anlegen fehlgeschlagen', code, msg, e2?.message)
  return { error: 'Das Konto konnte nicht angelegt werden. Bitte später noch einmal versuchen.', status: 500 }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function checkInput(b: Record<string, unknown>) {
  const email = String(b.email ?? '').trim().toLowerCase()
  const password = String(b.password ?? '')
  const name = String(b.name ?? '').trim().slice(0, 80)
  if (!EMAIL.test(email) || email.length > 200) return { error: 'Bitte eine gültige E-Mail-Adresse eingeben.' }
  if (password.length < 8 || password.length > 200) return { error: 'Das Passwort braucht mindestens 8 Zeichen.' }
  if (!name) return { error: 'Bitte einen Namen eingeben.' }
  return { email, password, name }
}

/** Konto anlegen – oder, falls die E-Mail schon ein Konto hat, mit dem Passwort bestätigen. */
async function findOrCreateUser(email: string, password: string, name: string): Promise<{ id: string } | { error: string }> {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name }, app_metadata: { created_by: 'kompass' } })
  if (data?.user) return { id: data.user.id }
  const msg = error?.message ?? ''
  if (/already|registered|exists/i.test(msg)) {
    const anon = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: s } = await anon.auth.signInWithPassword({ email, password })
    if (s?.user) return { id: s.user.id }
    return { error: 'Zu dieser E-Mail gibt es schon ein Konto – mit dem Passwort dieses Kontos geht es weiter.' }
  }
  return { error: 'Das Konto konnte nicht angelegt werden. Bitte später noch einmal versuchen.' }
}

async function loadInvite(token: string) {
  if (!token || token.length < 20 || token.length > 100) return null
  const { data } = await admin.from('kompass_invites').select('id, label, role_id, person_id, max_uses, uses, expires_at, revoked, kompass_roles(name)').eq('token', token).maybeSingle()
  if (!data) return null
  const expired = data.expires_at && new Date(data.expires_at) < new Date()
  const used = data.max_uses != null && data.uses >= data.max_uses
  return { ...data, valid: !data.revoked && !expired && !used }
}

/** Aufrufer aus dem Authorization-Header; nur aktive Admins. */
async function requireAdmin(req: Request) {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return null
  const { data } = await admin.auth.getUser(jwt)
  if (!data?.user) return null
  const { data: m } = await admin.from('kompass_members').select('is_admin, active').eq('user_id', data.user.id).maybeSingle()
  return m?.is_admin && m.active ? data.user.id : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail('Nur POST', 405)
  let b: Record<string, unknown>
  try {
    b = await req.json()
  } catch {
    return fail('Ungültige Anfrage')
  }

  switch (b.action) {
    // ------------------------------------------------ Ist die Einrichtung noch offen? (öffentlich, verrät sonst nichts)
    case 'status': {
      const { count } = await admin.from('kompass_members').select('user_id', { count: 'exact', head: true }).eq('is_admin', true)
      return json({ ok: true, setupOpen: (count ?? 0) === 0 })
    }

    // ------------------------------------------------ Einladung prüfen (öffentlich)
    case 'check-invite': {
      const inv = await loadInvite(String(b.token ?? ''))
      if (!inv) return fail('Diese Einladung gibt es nicht.', 404)
      if (!inv.valid) return fail('Diese Einladung ist abgelaufen oder schon aufgebraucht.', 410)
      const role = (inv.kompass_roles as { name?: string } | null)?.name ?? null
      return json({ ok: true, label: inv.label, role })
    }

    // ------------------------------------------------ Einladung einlösen (öffentlich)
    case 'redeem': {
      const inv = await loadInvite(String(b.token ?? ''))
      if (!inv) return fail('Diese Einladung gibt es nicht.', 404)
      if (!inv.valid) return fail('Diese Einladung ist abgelaufen oder schon aufgebraucht.', 410)
      const name = String(b.name ?? '').trim().slice(0, 80)
      const username = normalizeUsername(String(b.username ?? ''))
      const password = String(b.password ?? '')
      if (!name) return fail('Bitte einen Namen eingeben.')
      if (!USERNAME_RE.test(username)) return fail('Der Benutzername braucht mindestens 3 Zeichen: Buchstaben, Zahlen, Punkt, Minus oder Unterstrich.')
      if (password.length < 8 || password.length > 200) return fail('Das Passwort braucht mindestens 8 Zeichen.')
      const { data: taken } = await admin.from('kompass_members').select('user_id').eq('username', username).maybeSingle()
      if (taken) return fail('Diesen Benutzernamen gibt es schon – bitte einen anderen wählen.', 409)
      const user = await createMemberUser(username, password, name)
      if ('error' in user) return fail(user.error, user.status)
      const undo = async () => {
        if (user.created) await admin.auth.admin.deleteUser(user.id)
      }
      const { data: existing } = await admin.from('kompass_members').select('user_id').eq('user_id', user.id).maybeSingle()
      if (existing) return fail('Du bist schon dabei – melde dich einfach mit Benutzername und Passwort an.', 409)
      // Platz in der Einladung belegen (atomar, damit max_uses nicht überschritten wird)
      const { data: slot } = await admin.rpc('kompass_take_invite', { invite_id: inv.id })
      if (!slot) {
        await undo()
        return fail('Diese Einladung ist gerade aufgebraucht worden.', 410)
      }
      const { error } = await admin.from('kompass_members').insert({
        user_id: user.id,
        display_name: name,
        email: '',
        username,
        role_id: inv.role_id,
        person_id: inv.person_id,
      })
      if (error) {
        await undo()
        return fail('Konnte dich nicht eintragen. Bitte später noch einmal versuchen.', 500)
      }
      return json({ ok: true, username })
    }

    // ------------------------------------------------ Einmalige Einrichtung des Admins
    case 'setup': {
      const { count } = await admin.from('kompass_members').select('user_id', { count: 'exact', head: true }).eq('is_admin', true)
      if ((count ?? 0) > 0) return fail('Kompass ist schon eingerichtet.', 409)
      const { data: secret } = await admin.from('kompass_secrets').select('value').eq('key', 'setup_code').maybeSingle()
      const code = String(b.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (!secret || (await sha256(code)) !== secret.value) return fail('Der Einrichtungscode stimmt nicht.', 403)
      const input = checkInput(b)
      if ('error' in input) return fail(input.error!)
      const user = await findOrCreateUser(input.email!, input.password!, input.name!)
      if ('error' in user) return fail(user.error)
      const { error } = await admin.from('kompass_members').upsert({
        user_id: user.id,
        display_name: input.name,
        email: input.email,
        is_admin: true,
        role_id: null,
        active: true,
      })
      if (error) return fail('Einrichtung fehlgeschlagen.', 500)
      await admin.from('kompass_secrets').delete().eq('key', 'setup_code')
      return json({ ok: true })
    }

    // ------------------------------------------------ Admin: Passwort eines Mitglieds neu setzen
    case 'set-password': {
      const adminId = await requireAdmin(req)
      if (!adminId) return fail('Nur für den Admin.', 403)
      const userId = String(b.userId ?? '')
      const password = String(b.password ?? '')
      if (password.length < 8) return fail('Das Passwort braucht mindestens 8 Zeichen.')
      const { data: m } = await admin.from('kompass_members').select('user_id, is_admin').eq('user_id', userId).maybeSingle()
      if (!m || m.is_admin) return fail('Mitglied nicht gefunden.', 404)
      // Konten, die auch eine andere App im Projekt nutzt, nicht anfassen
      const { data: u } = await admin.auth.admin.getUserById(userId)
      if (u?.user?.app_metadata?.created_by !== 'kompass') return fail('Dieses Konto gehört auch zu einer anderen App – das Passwort kann nur die Person selbst ändern.', 409)
      const { error } = await admin.auth.admin.updateUserById(userId, { password })
      if (error) return fail('Passwort konnte nicht gesetzt werden.', 500)
      return json({ ok: true })
    }

    // ------------------------------------------------ Admin: Mitglied entfernen
    case 'remove-member': {
      const adminId = await requireAdmin(req)
      if (!adminId) return fail('Nur für den Admin.', 403)
      const userId = String(b.userId ?? '')
      const { data: m } = await admin.from('kompass_members').select('user_id, is_admin').eq('user_id', userId).maybeSingle()
      if (!m || m.is_admin) return fail('Mitglied nicht gefunden.', 404)
      await admin.from('kompass_responses').delete().eq('user_id', userId)
      const { error } = await admin.from('kompass_members').delete().eq('user_id', userId)
      if (error) return fail('Konnte das Mitglied nicht entfernen.', 500)
      // Reine Kompass-Konten ganz löschen (Benutzername wird wieder frei); Konten anderer Apps bleiben
      const { data: u } = await admin.auth.admin.getUserById(userId)
      const mail = u?.user?.email ?? ''
      if (u?.user?.app_metadata?.created_by === 'kompass' && mail.endsWith(`@${MEMBER_DOMAIN}`)) await admin.auth.admin.deleteUser(userId)
      return json({ ok: true })
    }
  }
  return fail('Unbekannte Aktion')
})
