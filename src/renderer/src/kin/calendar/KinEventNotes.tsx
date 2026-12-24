// Kin calendar: what the user must know before a change of an event, and what went wrong.
import type { ReactNode } from 'react'
import { ExternalLink, Repeat } from 'lucide-react'
import type { KinEventResult, KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { Checkbox } from '@/components/ui/checkbox'
import { openKinEventPage } from './use-kin-calendar'

/** Kin emails nobody without this tick. */
export function KinEventGuests({
  guests,
  checked,
  onChange
}: {
  guests: number
  checked: boolean
  onChange: (checked: boolean) => void
}): React.JSX.Element {
  return (
    <div>
      <label className="kin-event-check">
        <Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />
        {guests === 1 ? 'Email the guest' : `Email the ${guests} guests`}
      </label>
      {checked ? null : (
        <div className="kin-rem-hint kin-event-check-hint">
          A guest without Google Calendar gets the change only by email.
        </div>
      )}
    </div>
  )
}

export function KinEventRepeats({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="kin-rem-hint kin-event-note">
      <Repeat className="size-3.5" aria-hidden />
      This event repeats. {children}
    </div>
  )
}

export function KinEventWebLink({ meeting }: { meeting: KinMeeting }): React.JSX.Element | null {
  return meeting.webUrl ? (
    <button
      type="button"
      className="kin-rem-more-link kin-event-note"
      onClick={() => openKinEventPage(meeting.key)}
    >
      <ExternalLink className="size-3.5" aria-hidden />
      Open in Google Calendar
    </button>
  ) : null
}

export function KinEventFailure({
  result,
  onReload
}: {
  result: KinEventResult | null
  onReload: () => void
}): React.JSX.Element | null {
  if (!result || result.ok) {
    return null
  }
  if (result.reason !== 'changed') {
    return (
      <div className="kin-event-failure" role="alert">
        {result.message}
      </div>
    )
  }
  return (
    <div className="kin-event-failure" role="alert">
      Somebody changed this event in Google at the same time. Kin did not save your change.
      <button type="button" className="kin-event-reload" onClick={onReload}>
        Show the new version
      </button>
    </div>
  )
}
