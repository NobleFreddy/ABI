/** Entscheidung pro Bereich beim Cloud-Abgleich – rein, ohne Seiteneffekte (getestet). */
import { sameData } from './stable'

export type SyncAction = 'upload' | 'download' | 'synced' | 'none' | 'conflict'

export interface AreaSituation {
  /** Dieses Gerät hat den Bereich für dieses Konto schon einmal abgeglichen */
  known: boolean
  /** updated_at des Cloud-Stands beim letzten Abgleich */
  syncedAt: string | null
  /** lokale Änderungen, die noch nicht hochgeladen sind */
  dirty: boolean
  /** auf diesem Gerät lagen beim Start schon Daten */
  localPresent: boolean
  cloud: { updatedAt: string; data?: unknown } | null
  local: unknown
}

export const newer = (a: string, b: string | null) => !b || new Date(a).getTime() > new Date(b).getTime()

export function planArea(s: AreaSituation): SyncAction {
  if (s.known) {
    if (!s.cloud) return s.dirty || s.syncedAt ? 'upload' : 'none'
    if (newer(s.cloud.updatedAt, s.syncedAt)) {
      if (!s.dirty) return 'download'
      return s.cloud.data !== undefined && sameData(s.local, s.cloud.data) ? 'synced' : 'conflict'
    }
    return s.dirty ? 'upload' : 'none'
  }
  if (!s.cloud) return s.localPresent ? 'upload' : 'none'
  if (!s.localPresent) return 'download'
  return sameData(s.local, s.cloud.data) ? 'synced' : 'conflict'
}
