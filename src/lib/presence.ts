/**
 * Merkt sich beim Start, welche Bereiche auf diesem Gerät schon Daten hatten –
 * bevor die Stores sich initialisieren. Muss in main.tsx als ERSTES importiert werden.
 * Leere Geräte übernehmen beim ersten Cloud-Abgleich einfach den Cloud-Stand.
 */
export const AREA_STORAGE_KEYS = {
  abi: 'abi-cockpit-data',
  core: 'kompass-core',
  stufe: 'kompass-stufe',
  konzert: 'kompass-konzert',
  schule: 'kompass-schule',
  leben: 'kompass-leben',
} as const

export type AreaKey = keyof typeof AREA_STORAGE_KEYS
export const AREA_KEYS = Object.keys(AREA_STORAGE_KEYS) as AreaKey[]

function snapshot(): Record<AreaKey, boolean> {
  const out = {} as Record<AreaKey, boolean>
  for (const k of AREA_KEYS) {
    try {
      out[k] = localStorage.getItem(AREA_STORAGE_KEYS[k]) != null
    } catch {
      out[k] = false
    }
  }
  return out
}

export const LOCAL_AT_START = typeof localStorage === 'undefined' ? ({} as Record<AreaKey, boolean>) : snapshot()
