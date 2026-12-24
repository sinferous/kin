// Kin calendar: an event that the user cannot change here, and the question before a delete.
import { useEffect, useRef, useState } from 'react'
import type { KinEventResult, KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { Button } from '@/components/ui/button'
import { KinEventFailure, KinEventGuests, KinEventRepeats, KinEventWebLink } from './KinEventNotes'
import { eventWhen } from './kin-agenda'
import { changeKinEvent } from './use-kin-calendar'

function EventHead({
  meeting,
  now,
  title
}: {
  meeting: KinMeeting
  now: number
  title: string
}): React.JSX.Element {
  return (
    <div>
      <div className="kin-event-title">{title}</div>
      <div className="kin-cal-sub tabular-nums">
        {eventWhen(meeting, now)}
        {meeting.location ? ` · ${meeting.location}` : ''}
      </div>
    </div>
  )
}

export function KinEventCard({
  meeting,
  now,
  onRemove,
  onClose
}: {
  meeting: KinMeeting
  now: number
  onRemove: () => void
  onClose: () => void
}): React.JSX.Element {
  const others = meeting.owner === 'other'
  return (
    <div className="kin-rem-form" role="group" aria-label={meeting.title}>
      <EventHead meeting={meeting} now={now} title={meeting.title} />
      <div className="kin-rem-hint">
        {others
          ? 'Somebody else made this event, so only they can change it.'
          : 'Only Google Calendar can change this event.'}
      </div>
      <KinEventWebLink meeting={meeting} />
      <div className="kin-rem-actions">
        {others ? (
          <Button
            variant="ghost-muted-destructive"
            size="sm"
            className="mr-auto"
            onClick={onRemove}
          >
            Remove
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  )
}

export function KinEventDelete({
  meeting,
  now,
  onDeleted,
  onKeep,
  onReload
}: {
  meeting: KinMeeting
  now: number
  onDeleted: () => void
  onKeep: () => void
  onReload: () => void
}): React.JSX.Element {
  const [emailGuests, setEmailGuests] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [result, setResult] = useState<KinEventResult | null>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  useEffect(() => keepRef.current?.focus({ preventScroll: true }), [])

  const yours = meeting.owner === 'you'
  const remove = async (): Promise<void> => {
    setDeleting(true)
    setResult(null)
    const { id, version } = meeting
    const answer = await changeKinEvent({ type: 'delete', id, version, emailGuests })
    if (answer.ok) {
      onDeleted()
      return
    }
    setResult(answer)
    setDeleting(false)
  }

  return (
    <div
      className="kin-rem-form"
      role="alertdialog"
      aria-label={yours ? `Delete ${meeting.title}?` : `Remove ${meeting.title}?`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !deleting) {
          event.stopPropagation()
          onKeep()
        }
      }}
    >
      <EventHead
        meeting={meeting}
        now={now}
        title={
          yours ? `Delete “${meeting.title}”?` : `Remove “${meeting.title}” from your calendar?`
        }
      />
      {yours ? null : (
        <div className="kin-rem-hint">The other people keep it. Kin sends no email.</div>
      )}
      {meeting.repeats ? (
        <KinEventRepeats>Only this one is {yours ? 'deleted' : 'removed'}.</KinEventRepeats>
      ) : null}
      {yours && meeting.guests > 0 ? (
        <KinEventGuests guests={meeting.guests} checked={emailGuests} onChange={setEmailGuests} />
      ) : null}
      <KinEventFailure result={result} onReload={onReload} />
      <div className="kin-rem-actions">
        <Button ref={keepRef} variant="ghost" size="sm" disabled={deleting} onClick={onKeep}>
          Keep
        </Button>
        <Button variant="destructive" size="sm" disabled={deleting} onClick={() => void remove()}>
          {deleting ? 'One moment…' : yours ? 'Delete' : 'Remove'}
        </Button>
      </div>
    </div>
  )
}
