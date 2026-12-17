/** Admin: Mitglieder, Einladungslinks und Rollen – wer was sehen darf. */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { PersonSelect, useToast } from '../components/kit'
import { Badge, Button, Callout, Card, Checkbox, EmptyState, Field, Modal, PageHeader, Select, Tabs, TextInput, cx } from '../components/ui'
import { publishNow, refreshAdmin, useAdmin, type InviteRow, type MemberRow, type RoleRow } from '../lib/publish'
import { PERMISSIONS, PERMISSION_BY_ID } from '../lib/permissions'
import { appLink, callAuthFunction, randomToken, supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useCloud } from '../lib/cloud'
import { useStufe } from '../store/stufe'
import { usePreview } from '../member/Preview'
import { formatDate } from '../lib/dates'

type Tab = 'mitglieder' | 'einladungen' | 'rollen'

const ago = (iso: string | null) => {
  if (!iso) return 'noch nie'
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 2) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  const h = Math.round(min / 60)
  if (h < 24) return `vor ${h} Std.`
  const d = Math.round(h / 24)
  return `vor ${d} Tag${d === 1 ? '' : 'en'}`
}

export function Mitglieder() {
  const [sp, setSp] = useSearchParams()
  const tab = (sp.get('tab') as Tab) || 'mitglieder'
  const { members, invites, roles, loaded, loadError } = useAdmin()
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    void refreshAdmin()
  }, [])

  const others = members.filter((m) => !m.is_admin)
  return (
    <div className="space-y-5">
      <PageHeader
        title="Mitglieder & Freigaben"
        subtitle="Wer Kompass mit dir nutzt und was jede Rolle sieht. Abi, Schule, Stufenliste und „Ich“ bleiben immer nur bei dir."
        actions={
          <Button icon="eye" onClick={() => setPreviewOpen(true)} disabled={!roles.length}>
            Als Mitglied ansehen
          </Button>
        }
      />
      <PublishStatus />
      {loadError && (
        <Callout tone="red" icon="alert">
          {loadError}
        </Callout>
      )}
      <Tabs
        value={tab}
        onChange={(t) => setSp(t === 'mitglieder' ? {} : { tab: t }, { replace: true })}
        tabs={[
          { value: 'mitglieder', label: `Mitglieder (${others.length})` },
          { value: 'einladungen', label: `Einladungslinks (${invites.filter((i) => inviteState(i) === 'aktiv').length})` },
          { value: 'rollen', label: `Rollen (${roles.length})` },
        ]}
      />
      {!loaded && !loadError ? (
        <p className="text-sm text-slate-500">Lädt …</p>
      ) : tab === 'mitglieder' ? (
        <MembersTab onInvite={() => setSp({ tab: 'einladungen' }, { replace: true })} />
      ) : tab === 'einladungen' ? (
        <InvitesTab />
      ) : (
        <RolesTab />
      )}
      <PreviewDialog open={previewOpen} onClose={() => setPreviewOpen(false)} />
    </div>
  )
}

function PublishStatus() {
  const { publishing, publishedAt, publishError } = useAdmin()
  const ready = useCloud((s) => s.ready)
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/70 bg-white px-4 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-900/70">
      <Icon name={publishError ? 'alert' : 'shield'} className={cx('size-4', publishError ? 'text-amber-500' : 'text-emerald-500')} />
      <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">
        {!ready
          ? 'Freigaben werden nach dem Cloud-Abgleich aktualisiert …'
          : publishError
            ? publishError
            : publishing
              ? 'Freigaben werden aktualisiert …'
              : `Freigaben aktuell · ${publishedAt ? ago(publishedAt) : 'noch nicht veröffentlicht'}. Änderungen an Programm, Proben, Aufgaben und Material gehen automatisch raus.`}
      </span>
      <Button size="sm" variant="ghost" icon="reset" disabled={!ready || publishing} onClick={() => void publishNow(true)}>
        Jetzt aktualisieren
      </Button>
    </div>
  )
}

// ------------------------------------------------------------------ Mitglieder

function MembersTab({ onInvite }: { onInvite: () => void }) {
  const { members, roles } = useAdmin()
  const people = useStufe((s) => s.people)
  const me = useAuth((s) => s.me)
  const [edit, setEdit] = useState<MemberRow | null>(null)
  const sorted = [...members].sort((a, b) => Number(b.is_admin) - Number(a.is_admin) || a.display_name.localeCompare(b.display_name, 'de'))
  const others = sorted.filter((m) => !m.is_admin)
  return (
    <>
      <Card bodyClass="p-0">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {sorted.map((m) => {
            const role = roles.find((r) => r.id === m.role_id)
            const person = people.find((p) => p.id === m.person_id)
            const perms = [...(role?.permissions ?? []), ...m.extra_permissions]
            const needsPerson = !m.is_admin && !person && (perms.includes('konzert.aufgaben') || perms.includes('konzert.proben'))
            return (
              <li key={m.user_id}>
                <button
                  disabled={m.is_admin}
                  onClick={() => setEdit(m)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 disabled:cursor-default disabled:hover:bg-transparent dark:hover:bg-slate-800/50"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {(m.display_name || m.username || m.email || '?')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{m.display_name || 'Ohne Namen'}</span>
                      {m.is_admin ? <Badge tone="brand">Admin{m.user_id === me?.userId ? ' · du' : ''}</Badge> : <Badge>{role?.name ?? 'keine Rolle'}</Badge>}
                      {!m.active && <Badge tone="amber">pausiert</Badge>}
                      {m.extra_permissions.length > 0 && <Badge tone="blue">+{m.extra_permissions.length} Recht{m.extra_permissions.length === 1 ? '' : 'e'}</Badge>}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {m.username ?? m.email}
                      {person ? ` · ${person.name}` : ''}
                      {!m.is_admin && ` · zuletzt ${ago(m.last_seen_at)}`}
                    </span>
                    {needsPerson && <span className="block text-xs text-amber-600">Mit keiner Person verknüpft – eigene Aufgaben und Proben bleiben leer.</span>}
                  </span>
                  {!m.is_admin && <Icon name="chevronRight" className="size-4 text-slate-400" />}
                </button>
              </li>
            )
          })}
        </ul>
        {others.length === 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800">
            <EmptyState icon="users" title="Noch niemand dabei">
              Erstelle einen Einladungslink und schick ihn per Messenger – wer ihn öffnet, legt sich mit Benutzername und Passwort einen Zugang an – ohne E-Mail.
              <div className="mt-3">
                <Button variant="primary" icon="link" onClick={onInvite}>
                  Einladungslink erstellen
                </Button>
              </div>
            </EmptyState>
          </div>
        )}
      </Card>
      {edit && <MemberDialog member={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function MemberDialog({ member, onClose }: { member: MemberRow; onClose: () => void }) {
  const roles = useAdmin((s) => s.roles)
  const toast = useToast((s) => s.show)
  const [name, setName] = useState(member.display_name)
  const [roleId, setRoleId] = useState(member.role_id)
  const [personId, setPersonId] = useState(member.person_id)
  const [extra, setExtra] = useState<string[]>(member.extra_permissions)
  const [active, setActive] = useState(member.active)
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const rolePerms = roles.find((r) => r.id === roleId)?.permissions ?? []

  const save = async () => {
    setBusy(true)
    const { error } = await supabase
      .from('kompass_members')
      .update({ display_name: name.trim().slice(0, 80), role_id: roleId, person_id: personId, extra_permissions: extra.filter((p) => !rolePerms.includes(p)), active })
      .eq('user_id', member.user_id)
    setBusy(false)
    if (error) return toast('Konnte nicht speichern')
    await refreshAdmin()
    void publishNow()
    toast('Gespeichert')
    onClose()
  }
  const remove = async () => {
    setBusy(true)
    try {
      await callAuthFunction({ action: 'remove-member', userId: member.user_id })
    } catch (e) {
      setBusy(false)
      return toast(e instanceof Error ? e.message : 'Konnte nicht entfernen')
    }
    setBusy(false)
    await refreshAdmin()
    void publishNow()
    toast('Zugang entfernt')
    onClose()
  }
  const setPassword = async () => {
    if (pw.length < 8) return toast('Mindestens 8 Zeichen')
    setBusy(true)
    try {
      await callAuthFunction({ action: 'set-password', userId: member.user_id, password: pw })
      setPw('')
      toast('Neues Passwort gesetzt – gib es der Person direkt weiter')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Hat nicht geklappt')
    }
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={member.display_name || member.username || member.email}
      footer={
        <>
          {confirmRemove ? (
            <Button variant="danger" onClick={remove} disabled={busy} className="mr-auto">
              Wirklich entfernen
            </Button>
          ) : (
            <Button variant="ghost" icon="trash" onClick={() => setConfirmRemove(true)} className="mr-auto">
              Entfernen
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          {member.username ? (
            <>
              Benutzername: <span className="font-mono text-slate-700 dark:text-slate-300">{member.username}</span>
            </>
          ) : (
            member.email
          )}
        </p>
        <Field label="Name">
          <TextInput value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Rolle">
          <Select value={roleId ?? ''} onChange={(e) => setRoleId(e.target.value || null)}>
            <option value="">— keine Rolle (sieht nichts) —</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Person aus der Stufenliste" hint="Damit sieht die Person ihre eigenen Aufgaben, Proben und ihre Anwesenheit.">
          <PersonSelect value={personId} onChange={setPersonId} placeholder="— nicht verknüpft —" />
        </Field>
        <div>
          <div className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">Sieht außerdem</div>
          <div className="flex flex-col items-start gap-1.5">
            {PERMISSIONS.map((p) => {
              const viaRole = rolePerms.includes(p.id)
              return (
                <Checkbox
                  key={p.id}
                  checked={viaRole || extra.includes(p.id)}
                  onChange={(v) => !viaRole && setExtra((x) => (v ? [...x, p.id] : x.filter((y) => y !== p.id)))}
                  label={
                    <span className={cx(viaRole && 'text-slate-400')}>
                      {p.label}
                      {viaRole && <span className="ml-1 text-[11px]">(über Rolle)</span>}
                    </span>
                  }
                />
              )
            })}
          </div>
        </div>
        <Checkbox checked={active} onChange={setActive} label="Zugang aktiv (aus = pausiert, sieht nichts mehr)" />
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">Passwort vergessen? Neues setzen</div>
          <div className="flex gap-2">
            <TextInput type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="mind. 8 Zeichen" />
            <Button onClick={setPassword} disabled={busy || pw.length < 8}>
              Setzen
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Einladungen

function inviteState(i: InviteRow): 'aktiv' | 'abgelaufen' | 'aufgebraucht' | 'widerrufen' {
  if (i.revoked) return 'widerrufen'
  if (i.expires_at && new Date(i.expires_at) < new Date()) return 'abgelaufen'
  if (i.max_uses != null && i.uses >= i.max_uses) return 'aufgebraucht'
  return 'aktiv'
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function InvitesTab() {
  const { invites, roles } = useAdmin()
  const people = useStufe((s) => s.people)
  const toast = useToast((s) => s.show)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const [showOld, setShowOld] = useState(false)
  const active = invites.filter((i) => inviteState(i) === 'aktiv')
  const old = invites.filter((i) => inviteState(i) !== 'aktiv')

  const revoke = async (i: InviteRow) => {
    const { error } = await supabase.from('kompass_invites').update({ revoked: true }).eq('id', i.id)
    if (error) return toast('Konnte nicht widerrufen')
    await refreshAdmin()
    toast('Link widerrufen')
  }
  const remove = async (i: InviteRow) => {
    const { error } = await supabase.from('kompass_invites').delete().eq('id', i.id)
    if (error) return toast('Konnte nicht löschen')
    await refreshAdmin()
  }

  const row = (i: InviteRow) => {
    const st = inviteState(i)
    const role = roles.find((r) => r.id === i.role_id)
    const person = people.find((p) => p.id === i.person_id)
    return (
      <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{i.label || 'Einladung'}</span>
            <Badge>{role?.name ?? 'ohne Rolle'}</Badge>
            {st !== 'aktiv' && <Badge tone={st === 'aufgebraucht' ? 'green' : 'slate'}>{st}</Badge>}
          </div>
          <div className="text-xs text-slate-500">
            {i.uses}
            {i.max_uses != null ? ` von ${i.max_uses}` : ''} genutzt
            {i.expires_at ? ` · gültig bis ${formatDate(i.expires_at.slice(0, 10))}` : ' · unbefristet'}
            {person ? ` · für ${person.name}` : ''}
          </div>
        </div>
        {st === 'aktiv' ? (
          <div className="flex gap-1">
            <Button size="sm" icon="link" onClick={async () => toast((await copy(appLink(`/einladung/${i.token}`))) ? 'Link kopiert' : 'Kopieren nicht möglich')}>
              Link kopieren
            </Button>
            <Button size="sm" variant="ghost" onClick={() => revoke(i)}>
              Widerrufen
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" icon="trash" onClick={() => remove(i)}>
            Löschen
          </Button>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-slate-500">Ein Link legt fest, welche Rolle neue Mitglieder bekommen. Für eine ganze Gruppe (z. B. die Band) einfach mehrfach nutzbar machen.</p>
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)} disabled={!roles.length}>
          Neuer Einladungslink
        </Button>
      </div>
      <Card bodyClass="p-0">
        {active.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{active.map(row)}</ul>
        ) : (
          <EmptyState icon="link" title="Keine aktiven Einladungslinks" />
        )}
      </Card>
      {old.length > 0 && (
        <div>
          <button onClick={() => setShowOld((x) => !x)} className="flex items-center gap-1 text-sm font-medium text-slate-500">
            <Icon name={showOld ? 'chevronDown' : 'chevronRight'} className="size-4" /> Abgelaufene & benutzte ({old.length})
          </button>
          {showOld && (
            <Card className="mt-2" bodyClass="p-0">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">{old.map(row)}</ul>
            </Card>
          )}
        </div>
      )}
      {creating && (
        <NewInviteDialog
          onClose={() => setCreating(false)}
          onCreated={(token) => {
            setCreating(false)
            setCreated(appLink(`/einladung/${token}`))
          }}
        />
      )}
      <Modal open={!!created} onClose={() => setCreated(null)} title="Einladungslink ist bereit">
        <div className="space-y-3">
          <p className="text-sm text-slate-500">Schick diesen Link an die Person oder Gruppe. Wer ihn hat, kann sich anmelden – also nicht öffentlich posten.</p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs break-all dark:border-slate-700 dark:bg-slate-800">{created}</div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon="link" onClick={async () => toast((await copy(created ?? '')) ? 'Link kopiert' : 'Kopieren nicht möglich')}>
              Kopieren
            </Button>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <Button icon="upload" onClick={() => navigator.share({ title: 'Einladung zu Kompass', text: 'Hier ist dein Zugang fürs Abikonzert:', url: created ?? '' }).catch(() => {})}>
                Teilen
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  )
}

const EXPIRY = [
  { v: '1', label: '1 Tag' },
  { v: '7', label: '7 Tage' },
  { v: '30', label: '30 Tage' },
  { v: '', label: 'unbefristet' },
]
const USES = [
  { v: '1', label: 'einmal (eine Person)' },
  { v: '5', label: 'bis zu 5 Personen' },
  { v: '15', label: 'bis zu 15 Personen' },
  { v: '50', label: 'bis zu 50 Personen' },
  { v: '', label: 'unbegrenzt' },
]

function NewInviteDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (token: string) => void }) {
  const roles = useAdmin((s) => s.roles)
  const toast = useToast((s) => s.show)
  const [label, setLabel] = useState('')
  const [roleId, setRoleId] = useState(roles[0]?.id ?? '')
  const [personId, setPersonId] = useState<string | null>(null)
  const [days, setDays] = useState('7')
  const [uses, setUses] = useState('1')
  const [busy, setBusy] = useState(false)
  const role = roles.find((r) => r.id === roleId)

  const create = async () => {
    setBusy(true)
    const token = randomToken()
    const { error } = await supabase.from('kompass_invites').insert({
      token,
      label: label.trim().slice(0, 80),
      role_id: roleId || null,
      person_id: personId,
      max_uses: personId ? 1 : uses ? Number(uses) : null,
      expires_at: days ? new Date(Date.now() + Number(days) * 86400000).toISOString() : null,
    })
    setBusy(false)
    if (error) return toast('Link konnte nicht erstellt werden')
    await refreshAdmin()
    onCreated(token)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Neuer Einladungslink"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" onClick={create} disabled={busy || !roleId}>
            Link erstellen
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Wofür?" hint="Nur für dich, z. B. „Band“, „Technik-Team“ oder ein Name.">
          <TextInput value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} autoFocus />
        </Field>
        <Field label="Rolle">
          <Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        {role && (
          <p className="-mt-2 text-xs text-slate-500">
            Sieht: {role.permissions.length ? role.permissions.map((p) => PERMISSION_BY_ID[p as keyof typeof PERMISSION_BY_ID]?.label ?? p).join(', ') : 'nichts'}
          </p>
        )}
        <Field label="Für eine bestimmte Person?" hint="Optional. Verknüpft das neue Konto direkt mit der Person aus der Stufenliste – der Link gilt dann nur einmal.">
          <PersonSelect value={personId} onChange={setPersonId} placeholder="— offen für alle mit dem Link —" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Gültig">
            <Select value={days} onChange={(e) => setDays(e.target.value)}>
              {EXPIRY.map((x) => (
                <option key={x.v} value={x.v}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nutzbar">
            <Select value={personId ? '1' : uses} onChange={(e) => setUses(e.target.value)} disabled={!!personId}>
              {USES.map((x) => (
                <option key={x.v} value={x.v}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {!personId && uses !== '1' && (
          <Callout tone="blue" icon="info">
            Bei Gruppen-Links verknüpfst du die Personen danach unter „Mitglieder“ – dann sehen sie ihre eigenen Aufgaben und Proben.
          </Callout>
        )}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ Rollen

function RolesTab() {
  const { roles, members } = useAdmin()
  const toast = useToast((s) => s.show)
  const add = async () => {
    const { error } = await supabase.from('kompass_roles').insert({ name: 'Neue Rolle', permissions: [], sort: roles.length + 1 })
    if (error) return toast('Konnte Rolle nicht anlegen')
    await refreshAdmin()
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-sm text-slate-500">Haken setzen = sieht diesen Bereich. Änderungen gelten sofort für alle mit der Rolle.</p>
        <Button icon="plus" onClick={add}>
          Neue Rolle
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((r) => (
          <RoleCard key={r.id} role={r} memberCount={members.filter((m) => m.role_id === r.id).length} />
        ))}
      </div>
    </div>
  )
}

function RoleCard({ role, memberCount }: { role: RoleRow; memberCount: number }) {
  const toast = useToast((s) => s.show)
  const [name, setName] = useState(role.name)
  const [desc, setDesc] = useState(role.description)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    setName(role.name)
    setDesc(role.description)
  }, [role.name, role.description])

  const patch = async (p: Partial<RoleRow>) => {
    const { error } = await supabase.from('kompass_roles').update(p).eq('id', role.id)
    if (error) return toast('Konnte nicht speichern')
    await refreshAdmin()
  }
  const remove = async () => {
    const { error } = await supabase.from('kompass_roles').delete().eq('id', role.id)
    if (error) return toast('Konnte Rolle nicht löschen')
    await refreshAdmin()
    toast('Rolle gelöscht')
  }
  return (
    <Card>
      <div className="space-y-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <TextInput
              value={name}
              maxLength={60}
              aria-label="Name der Rolle"
              className="h-9 w-full font-semibold"
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() && name !== role.name && patch({ name: name.trim() })}
            />
            <TextInput
              value={desc}
              maxLength={300}
              aria-label="Beschreibung"
              placeholder="Kurze Beschreibung (optional)"
              className="h-8 w-full text-xs"
              onChange={(e) => setDesc(e.target.value)}
              onBlur={() => desc !== role.description && patch({ description: desc })}
            />
          </div>
          <Badge className="mt-2 shrink-0">
            {memberCount} {memberCount === 1 ? 'Person' : 'Personen'}
          </Badge>
        </div>
        <div className="flex flex-col items-start gap-1.5">
          {PERMISSIONS.map((p) => (
            <Checkbox
              key={p.id}
              checked={role.permissions.includes(p.id)}
              onChange={(v) => patch({ permissions: v ? [...role.permissions, p.id] : role.permissions.filter((x) => x !== p.id) })}
              label={
                <span>
                  {p.label}
                  <span className="block text-[11px] text-slate-500">{p.desc}</span>
                </span>
              }
            />
          ))}
        </div>
        <div className="flex justify-end">
          {confirm ? (
            <Button size="sm" variant="danger" onClick={remove}>
              {memberCount ? `Löschen – ${memberCount} verlieren ihre Rolle` : 'Wirklich löschen'}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
              Rolle löschen
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

// ------------------------------------------------------------------ Vorschau

function PreviewDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const roles = useAdmin((s) => s.roles)
  const members = useAdmin((s) => s.members)
  const people = useStufe((s) => s.people)
  const setPreview = usePreview((s) => s.set)
  const nav = useNavigate()
  const [roleId, setRoleId] = useState('')
  const [personId, setPersonId] = useState<string | null>(null)
  const linked = useMemo(() => members.filter((m) => m.person_id && !m.is_admin), [members])
  useEffect(() => {
    if (open && !roleId && roles[0]) setRoleId(roles[0].id)
  }, [open, roleId, roles])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Als Mitglied ansehen"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button
            variant="primary"
            icon="eye"
            disabled={!roleId}
            onClick={() => {
              setPreview(roleId, personId)
              nav('/vorschau')
            }}
          >
            Vorschau öffnen
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">Zeigt genau das, was ein Mitglied mit dieser Rolle sieht – berechnet aus deinen aktuellen Daten.</p>
        <Field label="Rolle">
          <Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Als Person (optional)" hint="Für „eigene Aufgaben“ und die eigene Anwesenheit.">
          <PersonSelect value={personId} onChange={setPersonId} placeholder="— ohne Person —" />
        </Field>
        {linked.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {linked.map((m) => (
              <button
                key={m.user_id}
                onClick={() => {
                  if (m.role_id) setRoleId(m.role_id)
                  setPersonId(m.person_id)
                }}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {m.display_name || people.find((p) => p.id === m.person_id)?.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
