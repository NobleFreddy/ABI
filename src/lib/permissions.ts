/** Was Mitglieder sehen dürfen. Die Datenbank prüft dieselben Kennungen (kompass_private.kompass_can). */
import type { IconName } from '../components/Icon'

export const PERMISSIONS = [
  { id: 'konzert.programm', label: 'Programm & Ablauf', desc: 'Nummern mit Uhrzeiten, Mitwirkenden und Technikbedarf', icon: 'list' },
  { id: 'konzert.proben', label: 'Probenplan', desc: 'Probentermine sehen, zu- oder absagen, eigene Anwesenheit', icon: 'mic' },
  { id: 'konzert.aufgaben', label: 'Eigene Aufgaben', desc: 'Zugewiesene Konzert-Aufgaben sehen und abhaken', icon: 'checkSquare' },
  { id: 'konzert.team', label: 'Alle Konzert-Aufgaben', desc: 'Das ganze Aufgaben-Board lesen: wer macht was bis wann', icon: 'users' },
  { id: 'konzert.material', label: 'Materialliste', desc: 'Was fehlt, was ist organisiert, wer kümmert sich', icon: 'package' },
] as const satisfies readonly { id: string; label: string; desc: string; icon: IconName }[]

export type PermissionId = (typeof PERMISSIONS)[number]['id']

export const PERMISSION_BY_ID = Object.fromEntries(PERMISSIONS.map((p) => [p.id, p])) as Record<PermissionId, (typeof PERMISSIONS)[number]>
