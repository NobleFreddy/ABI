/** Zu- und Absagen der Mitglieder zu einer Probe (Admin-Ansicht). */
import { useMemo } from 'react'
import { useAdmin } from '../lib/publish'
import { Badge, type Tone } from './ui'

export type RsvpStatus = 'ja' | 'nein' | 'vielleicht'
export const RSVP_LABEL: Record<RsvpStatus, { label: string; tone: Tone }> = {
  ja: { label: 'kommt', tone: 'green' },
  vielleicht: { label: 'vielleicht', tone: 'amber' },
  nein: { label: 'kann nicht', tone: 'red' },
}

export function useRsvps(rehearsalId: string) {
  const responses = useAdmin((s) => s.responses)
  const members = useAdmin((s) => s.members)
  return useMemo(() => {
    const list = responses
      .filter((r) => r.kind === 'rsvp' && r.target === rehearsalId && r.value.status)
      .map((r) => {
        const m = members.find((x) => x.user_id === r.user_id)
        return { userId: r.user_id, name: m?.display_name || 'Unbekannt', personId: m?.person_id ?? null, status: r.value.status as RsvpStatus, note: r.value.note ?? '' }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    const byPerson = new Map(list.filter((x) => x.personId).map((x) => [x.personId as string, x]))
    return { list, byPerson }
  }, [responses, members, rehearsalId])
}

export function RsvpSummary({ rehearsalId }: { rehearsalId: string }) {
  const { list } = useRsvps(rehearsalId)
  if (!list.length) return null
  const count = (s: RsvpStatus) => list.filter((x) => x.status === s).length
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Rückmeldungen</h3>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(Object.keys(RSVP_LABEL) as RsvpStatus[]).map((s) => (
            <Badge key={s} tone={RSVP_LABEL[s].tone}>
              {RSVP_LABEL[s].label}: {count(s)}
            </Badge>
          ))}
        </div>
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {list.map((x) => (
          <li key={x.userId} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{x.name}</span>
            <Badge tone={RSVP_LABEL[x.status].tone}>{RSVP_LABEL[x.status].label}</Badge>
            {x.note && <span className="text-xs text-slate-500">„{x.note}“</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
