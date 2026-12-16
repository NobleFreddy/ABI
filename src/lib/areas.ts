import type { IconName } from '../components/Icon'

/** Lebensbereiche – jeder Eintrag (Aufgabe, Termin) gehört zu genau einem Bereich. */
export type AreaId = 'abi' | 'konzert' | 'stufe' | 'schule' | 'privat'

export interface AreaMeta {
  id: AreaId
  label: string
  short: string
  color: string
  icon: IconName
}

export const AREAS: AreaMeta[] = [
  { id: 'abi', label: 'Abi', short: 'abi', color: 'var(--area-abi)', icon: 'grades' },
  { id: 'konzert', label: 'Abikonzert', short: 'konzert', color: 'var(--area-konzert)', icon: 'music' },
  { id: 'stufe', label: 'Stufe', short: 'stufe', color: 'var(--area-stufe)', icon: 'users' },
  { id: 'schule', label: 'Schule', short: 'schule', color: 'var(--area-schule)', icon: 'book' },
  { id: 'privat', label: 'Privat', short: 'privat', color: 'var(--area-privat)', icon: 'user' },
]

export const AREA_BY_ID = Object.fromEntries(AREAS.map((a) => [a.id, a])) as Record<AreaId, AreaMeta>

/** Schlüsselwörter für #tags in der Schnellerfassung */
export const AREA_TAGS: Record<string, AreaId> = {
  abi: 'abi',
  konzert: 'konzert',
  abikonzert: 'konzert',
  probe: 'konzert',
  stufe: 'stufe',
  schule: 'schule',
  privat: 'privat',
  ich: 'privat',
  ha: 'schule',
  klausur: 'schule',
}
