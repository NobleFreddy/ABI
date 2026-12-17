/** Admin: Mitglieder-Ansicht als Vorschau – berechnet aus den eigenen (lokalen) Daten, nichts wird gespeichert. */
import { useMemo } from 'react'
import { Navigate } from 'react-router'
import { create } from 'zustand'
import { MemberCtx, type MemberView } from '../lib/member'
import { buildPersonal, buildShared, type PersonalKey, type SharedKey } from '../lib/share'
import { useAdmin } from '../lib/publish'
import { useKonzert } from '../store/konzert'
import { useCore } from '../store/core'
import { useStufe } from '../store/stufe'
import { MemberRoutes } from './MemberApp'

interface PreviewState {
  roleId: string | null
  personId: string | null
  set: (roleId: string | null, personId: string | null) => void
}
export const usePreview = create<PreviewState>((set) => ({ roleId: null, personId: null, set: (roleId, personId) => set({ roleId, personId }) }))

export function MemberPreview() {
  const { roleId, personId } = usePreview()
  const roles = useAdmin((s) => s.roles)
  const konzert = useKonzert()
  const tasks = useCore((s) => s.tasks)
  const people = useStufe((s) => s.people)
  const role = roles.find((r) => r.id === roleId)

  const view = useMemo<MemberView | null>(() => {
    if (!role) return null
    const src = { konzert: { info: konzert.info, acts: konzert.acts, rehearsals: konzert.rehearsals, material: konzert.material }, tasks, people }
    const now = new Date().toISOString()
    const shared = buildShared(src)
    const personal = personId ? buildPersonal(src, personId) : null
    const perms = role.permissions
    const sharedMap: MemberView['shared'] = {}
    for (const [k, data] of Object.entries(shared)) if (perms.includes(k)) sharedMap[k as SharedKey] = { data, updatedAt: now }
    const personalMap: MemberView['personal'] = {}
    if (personal) {
      if (perms.includes('konzert.aufgaben')) personalMap['konzert.aufgaben' as PersonalKey] = { data: personal['konzert.aufgaben'], updatedAt: now }
      if (perms.includes('konzert.proben')) personalMap['konzert.mein' as PersonalKey] = { data: personal['konzert.mein'], updatedAt: now }
    }
    return {
      shared: sharedMap,
      personal: personalMap,
      responses: [],
      name: people.find((p) => p.id === personId)?.name ?? '',
      role: role.name,
      permissions: perms,
      preview: true,
      loading: false,
      error: null,
      loadedAt: now,
      refresh: () => {},
      respond: async () => false,
    }
  }, [role, konzert.info, konzert.acts, konzert.rehearsals, konzert.material, tasks, people, personId])

  if (!view) return <Navigate to="/mitglieder" replace />
  return (
    <MemberCtx.Provider value={view}>
      <MemberRoutes base="/vorschau" />
    </MemberCtx.Provider>
  )
}
