/** Anmelden, einmalige Einrichtung des Admin-Kontos, Einladung einlösen, „kein Zugang“. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { Button, Checkbox, Field, TextInput } from '../components/ui'
import { useApplyTheme } from '../components/Layout'
import { callAuthFunction, rememberMe } from '../lib/supabase'
import { refreshMe, signIn, signOut, useAuth } from '../lib/auth'
import { cleanUsernameInput, loginNameFromEmail, normalizeUsername, usernameProblem } from '../lib/username'

function Frame({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useApplyTheme()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <Icon name="compass" className="size-5" />
          </div>
          <div className="leading-tight">
            <div className="font-semibold tracking-tight">Kompass</div>
            <div className="text-[11px] text-slate-500">Plan & Leben</div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
        {footer && <div className="mt-4 space-y-1 text-center text-xs text-slate-500">{footer}</div>}
      </div>
    </div>
  )
}

function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-900/30 dark:text-rose-200">
      {children}
    </p>
  )
}

export function Splash() {
  useApplyTheme()
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Icon name="compass" className="size-5 animate-spin [animation-duration:2.5s]" /> Kompass lädt …
      </div>
    </div>
  )
}

function RememberMe({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <Checkbox checked={value} onChange={onChange} label="Angemeldet bleiben" />
      <p className="mt-0.5 pl-6 text-xs text-slate-500">
        {value ? 'Auf fremden oder geteilten Geräten ausschalten.' : 'Du wirst abgemeldet, sobald der Browser geschlossen wird.'}
      </p>
    </div>
  )
}

// ------------------------------------------------------------------ Anmelden

export function Login() {
  const [login, setLogin] = useState('')
  const [remember, setRemember] = useState(rememberMe)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const [forgot, setForgot] = useState(false)

  useEffect(() => {
    callAuthFunction<{ setupOpen: boolean }>({ action: 'status' })
      .then((r) => setSetupOpen(!!r.setupOpen))
      .catch(() => {})
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(login, password, remember)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen')
      setBusy(false)
    }
  }

  return (
    <Frame
      title="Anmelden"
      subtitle="Mit deinem Benutzernamen und Passwort."
      footer={
        <>
          {setupOpen && (
            <p>
              Noch nicht eingerichtet?{' '}
              <Link to="/setup" className="font-medium text-brand-600 underline-offset-2 hover:underline">
                Admin-Konto einrichten
              </Link>
            </p>
          )}
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <Field label="Benutzername">
          <TextInput
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={login}
            onChange={(e) => setLogin(e.target.value)}
          />
        </Field>
        <Field label="Passwort">
          <TextInput type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <RememberMe value={remember} onChange={setRemember} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? 'Melde an …' : 'Anmelden'}
        </Button>
        <button type="button" onClick={() => setForgot((x) => !x)} className="w-full text-center text-xs text-slate-500 hover:underline">
          Passwort vergessen?
        </button>
        {forgot && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Melde dich bei der Person, die dich eingeladen hat – sie kann dir ein neues Passwort setzen. Danach kannst du es unter „Konto“ selbst ändern.
          </p>
        )}
      </form>
    </Frame>
  )
}

// ------------------------------------------------------------------ Passwort-Felder

function usePasswordPair() {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const problem = pw.length > 0 && pw.length < 8 ? 'Mindestens 8 Zeichen.' : pw2 && pw !== pw2 ? 'Die Passwörter stimmen nicht überein.' : ''
  const ok = pw.length >= 8 && pw === pw2
  const fields = (
    <>
      <Field label="Passwort" hint="Mindestens 8 Zeichen">
        <TextInput type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Field label="Passwort wiederholen">
        <TextInput type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </Field>
      {problem && <p className="text-xs text-rose-600">{problem}</p>}
    </>
  )
  return { pw, ok, fields }
}

// ------------------------------------------------------------------ Einrichtung (einmalig)

export function Setup() {
  const nav = useNavigate()
  const status = useAuth((s) => s.status)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const { pw, ok, fields } = usePasswordPair()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<boolean | null>(null)

  useEffect(() => {
    callAuthFunction<{ setupOpen: boolean }>({ action: 'status' })
      .then((r) => setOpen(!!r.setupOpen))
      .catch(() => setOpen(true))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      if (status === 'ready' || status === 'noAccess') await signOut()
      await callAuthFunction({ action: 'setup', code, name, email, password: pw })
      await signIn(email, pw)
      await refreshMe()
      nav('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Einrichtung fehlgeschlagen')
      setBusy(false)
    }
  }

  if (open === false)
    return (
      <Frame title="Schon eingerichtet" subtitle="Kompass hat bereits ein Admin-Konto.">
        <Link to="/" className="text-sm font-medium text-brand-600 hover:underline">
          Zur Anmeldung
        </Link>
      </Frame>
    )

  return (
    <Frame
      title="Admin-Konto einrichten"
      subtitle="Einmalig: Mit dem Einrichtungscode legst du dein Konto als Admin an. Danach ist der Code ungültig."
      footer={
        <p>
          <Link to="/" className="hover:underline">
            Zurück zur Anmeldung
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <Field label="Einrichtungscode" hint="Steht in der Datei KOMPASS-EINRICHTUNG.txt im Projektordner.">
          <TextInput required autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" className="font-mono" />
        </Field>
        <Field label="Dein Name">
          <TextInput required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="E-Mail" hint="Hast du hier schon ein Konto (z. B. Planspiel Börse)? Dann gilt dessen Passwort.">
          <TextInput type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {fields}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !ok}>
          {busy ? 'Richte ein …' : 'Einrichten'}
        </Button>
      </form>
    </Frame>
  )
}

// ------------------------------------------------------------------ Einladung einlösen

export function Einladung() {
  const { token = '' } = useParams()
  const nav = useNavigate()
  const auth = useAuth()
  const [check, setCheck] = useState<{ ok: boolean; label?: string; role?: string | null; error?: string } | null>(null)
  const [name, setName] = useState('')
  // Benutzername wird aus dem Namen vorgeschlagen, bis man ihn selbst ändert
  const [typedUsername, setTypedUsername] = useState<string | null>(null)
  const username = typedUsername ?? normalizeUsername(name)
  const finalUsername = normalizeUsername(username)
  const usernameIssue = username ? usernameProblem(finalUsername) : null
  const [remember, setRemember] = useState(true)
  const { pw, ok, fields } = usePasswordPair()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    callAuthFunction<{ ok: boolean; label: string; role: string | null }>({ action: 'check-invite', token })
      .then((r) => setCheck(r))
      .catch((e) => setCheck({ ok: false, error: e instanceof Error ? e.message : 'Einladung ungültig' }))
  }, [token])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok || usernameIssue) return
    setBusy(true)
    setError('')
    try {
      await callAuthFunction({ action: 'redeem', token, name, username: finalUsername, password: pw })
      await signIn(finalUsername, pw, remember)
      await refreshMe()
      nav('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Das hat nicht geklappt')
      setBusy(false)
    }
  }

  if (!check) return <Splash />
  if (!check.ok)
    return (
      <Frame title="Einladung ungültig" subtitle={check.error}>
        <p className="text-sm text-slate-500">Bitte frag nach einem neuen Link.</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline">
          Zur Anmeldung
        </Link>
      </Frame>
    )

  if (auth.status === 'ready' && !busy)
    return (
      <Frame title="Du bist schon angemeldet" subtitle={`Angemeldet als ${auth.me?.displayName || loginNameFromEmail(auth.session?.user.email ?? '') || 'jemand'}.`}>
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={() => nav('/', { replace: true })}>
            Weiter zu Kompass
          </Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Abmelden und Einladung nutzen
          </Button>
        </div>
      </Frame>
    )

  return (
    <Frame
      title="Willkommen bei Kompass"
      subtitle={
        <>
          Du wurdest eingeladen{check.label ? ` (${check.label})` : ''}
          {check.role ? (
            <>
              {' '}
              als <span className="font-medium text-slate-700 dark:text-slate-200">{check.role}</span>
            </>
          ) : null}
          . Leg dir einen Zugang an – du siehst danach nur, was für dich freigegeben ist.
        </>
      }
      footer={
        <p>
          Schon ein Konto?{' '}
          <Link to="/" className="font-medium text-brand-600 hover:underline">
            Anmelden
          </Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <Field label="Dein Name" hint="So sehen dich die anderen.">
          <TextInput required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Benutzername" hint="Damit meldest du dich an – ohne E-Mail. Gut merken!">
          <TextInput
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={30}
            value={username}
            onChange={(e) => setTypedUsername(cleanUsernameInput(e.target.value))}
            placeholder="z. B. anna.mueller"
            className="font-mono"
          />
        </Field>
        {usernameIssue && <p className="text-xs text-rose-600">{usernameIssue}</p>}
        {fields}
        <RememberMe value={remember} onChange={setRemember} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !ok || !!usernameIssue || !finalUsername}>
          {busy ? 'Lege an …' : 'Zugang anlegen'}
        </Button>
      </form>
    </Frame>
  )
}

// ------------------------------------------------------------------ Kein Zugang

export function NoAccess() {
  const { offline, session } = useAuth()
  return (
    <Frame
      title={offline ? 'Keine Verbindung' : 'Kein Zugang'}
      subtitle={
        offline
          ? 'Kompass konnte dein Konto gerade nicht prüfen. Bitte prüfe die Internetverbindung.'
          : `Das Konto ${loginNameFromEmail(session?.user.email ?? '')} ist für Kompass nicht freigeschaltet – oder der Zugang wurde pausiert.`
      }
    >
      <div className="flex flex-col gap-2">
        {offline && (
          <Button variant="primary" onClick={() => void refreshMe()}>
            Erneut versuchen
          </Button>
        )}
        <Button variant="secondary" onClick={() => void signOut()}>
          Abmelden
        </Button>
      </div>
    </Frame>
  )
}
