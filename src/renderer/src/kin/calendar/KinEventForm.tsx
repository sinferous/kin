// Kin calendar: the form to add an event or to change one.
import { useEffect, useRef, useState } from 'react'
import {
  KIN_NO_TITLE,
  type KinEventInput,
  type KinEventResult,
  type KinMeeting
} from '../../../../shared/kin/kin-calendar-types'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { KinEventDates } from './KinEventDates'
import { KinEventFailure, KinEventGuests, KinEventRepeats, KinEventWebLink } from './KinEventNotes'
import { draftInput, eventDraft, newEventDraft, setDraftAllDay } from './kin-event-draft'
import { changeKinEvent } from './use-kin-calendar'

type Props = {
  /** The event as the user saw it, or null for a new one. */
  meeting: KinMeeting | null
  now: number
  onSaved: (input: KinEventInput) => void
  onCancel: () => void
  onDelete: () => void
  /** Starts again with what Google has now. */
  onReload: () => void
}

export function KinEventForm({
  meeting,
  now,
  onSaved,
  onCancel,
  onDelete,
  onReload
}: Props): React.JSX.Element {
  // The same id for each try, so a lost answer from Google does not add the event twice.
  const [newId] = useState(() => createNonSecureContextUuid().replaceAll('-', ''))
  const [draft, setDraft] = useState(() => (meeting ? eventDraft(meeting) : newEventDraft(now)))
  const [emailGuests, setEmailGuests] = useState(false)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<KinEventResult | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' })
    titleRef.current?.focus({ preventScroll: true })
  }, [])

  const input = draftInput(draft)
  const untitled = meeting?.title === KIN_NO_TITLE
  const canSave = input !== null && (input.title.length > 0 || untitled) && !saving

  const save = async (): Promise<void> => {
    if (!canSave) {
      return
    }
    setSaving(true)
    setResult(null)
    const answer = await changeKinEvent(
      meeting
        ? { type: 'change', id: meeting.id, version: meeting.version, input, emailGuests }
        : { type: 'add', id: newId, input }
    )
    if (answer.ok) {
      onSaved(input)
      return
    }
    setResult(answer)
    setSaving(false)
  }

  return (
    <form
      ref={formRef}
      className="kin-rem-form"
      aria-label={meeting ? `Change ${meeting.title}` : 'New event'}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !saving) {
          event.stopPropagation()
          onCancel()
        }
      }}
    >
      <input
        ref={titleRef}
        className="kin-rem-input"
        placeholder="What is planned"
        value={draft.title}
        maxLength={300}
        onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        aria-label="Title"
      />
      <div className="kin-seg" role="radiogroup" aria-label="Length">
        {[false, true].map((allDay) => (
          <button
            key={String(allDay)}
            type="button"
            role="radio"
            aria-checked={draft.allDay === allDay}
            className={cn('kin-seg-btn', draft.allDay === allDay && 'is-on')}
            onClick={() => setDraft(setDraftAllDay(draft, allDay))}
          >
            {allDay ? 'All day' : 'Timed'}
          </button>
        ))}
      </div>
      <KinEventDates draft={draft} now={now} onChange={setDraft} />
      <input
        className="kin-rem-input"
        placeholder="Place"
        value={draft.location}
        maxLength={300}
        onChange={(event) => setDraft({ ...draft, location: event.target.value })}
        aria-label="Place"
      />
      {meeting && meeting.guests > 0 ? (
        <KinEventGuests guests={meeting.guests} checked={emailGuests} onChange={setEmailGuests} />
      ) : null}
      {meeting?.repeats ? <KinEventRepeats>Only this one changes.</KinEventRepeats> : null}
      {meeting ? <KinEventWebLink meeting={meeting} /> : null}
      <KinEventFailure result={result} onReload={onReload} />
      <div className="kin-rem-actions">
        {meeting ? (
          <Button
            type="button"
            variant="ghost-muted-destructive"
            size="sm"
            className="mr-auto"
            disabled={saving}
            onClick={onDelete}
          >
            {meeting.owner === 'you' ? 'Delete' : 'Remove'}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          {saving ? 'Saving…' : meeting ? 'Save' : 'Add'}
        </Button>
      </div>
    </form>
  )
}
