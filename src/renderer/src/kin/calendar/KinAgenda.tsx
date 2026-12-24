// Kin calendar: the events of the next weeks, grouped by day, in the Today column. A click on an
// event opens it above the list, so the user sees the other events while they choose a time.
import { useEffect, useState } from 'react'
import { Plus, Video } from 'lucide-react'
import type { KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { cn } from '@/lib/class-names'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'
import { formatClock } from '../reminders/kin-reminder-time'
import { KinEventCard, KinEventDelete } from './KinEventCard'
import { KinEventForm } from './KinEventForm'
import { agendaDays, shortDate, listedUntil, savedOutside } from './kin-agenda'
import { joinKinMeeting } from './use-kin-calendar'

const NOTE_MS = 10_000

type Open = { meeting: KinMeeting | null; step: 'look' | 'delete' }

function AgendaRow({
  meeting,
  open,
  onOpen
}: {
  meeting: KinMeeting
  open: boolean
  /** Undefined: the sign-in does not permit changes. */
  onOpen: (() => void) | undefined
}): React.JSX.Element {
  const text = (
    <>
      <span className="kin-rem-when tabular-nums">
        {meeting.allDay ? 'All day' : formatClock(meeting.startMs)}
      </span>
      <span className="kin-rem-title" title={meeting.title}>
        {meeting.title}
      </span>
    </>
  )
  return (
    <div
      className={cn(
        'kin-rem kin-cal-event',
        meeting.allDay && 'is-all-day',
        onOpen && 'can-open',
        open && 'is-open'
      )}
    >
      {onOpen ? (
        <button type="button" className="kin-cal-open" aria-expanded={open} onClick={onOpen}>
          {text}
        </button>
      ) : (
        text
      )}
      {meeting.joinUrl ? (
        <button
          type="button"
          className="kin-rem-more"
          aria-label={`Join ${meeting.title}`}
          onClick={() => joinKinMeeting(meeting.key)}
        >
          <Video className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

export function KinAgenda({
  meetings,
  known,
  now,
  canChange
}: {
  meetings: readonly KinMeeting[]
  /** False until Google's first answer: an empty list says nothing yet. */
  known: boolean
  now: number
  canChange: boolean
}): React.JSX.Element | null {
  const [open, setOpen] = useState<Open | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const folded = useKinFolded('calendar')
  const days = agendaDays(meetings, now)
  useEffect(() => {
    const timer = note ? window.setTimeout(() => setNote(null), NOTE_MS) : undefined
    return () => window.clearTimeout(timer)
  }, [note])
  if (days.length === 0 && !canChange) {
    return null
  }
  const show = (meeting: KinMeeting | null): void => {
    setNote(null)
    setOpen({ meeting, step: 'look' })
  }
  const close = (): void => setOpen(null)
  const reload = (): void => {
    const latest = meetings.find((m) => m.id === open?.meeting?.id)
    setOpen(latest ? { meeting: latest, step: 'look' } : null)
  }

  const panel = (): React.JSX.Element | null => {
    if (!open || !canChange) {
      return null
    }
    const { meeting, step } = open
    // A new version of the event starts the form again.
    const key = meeting ? `${meeting.id}${meeting.version}` : 'new'
    if (meeting && step === 'delete') {
      return (
        <KinEventDelete
          key={key}
          meeting={meeting}
          now={now}
          onDeleted={close}
          onKeep={close}
          onReload={reload}
        />
      )
    }
    const ask = (): void => setOpen({ meeting, step: 'delete' })
    if (meeting && !meeting.canChange) {
      return <KinEventCard key={key} meeting={meeting} now={now} onRemove={ask} onClose={close} />
    }
    return (
      <KinEventForm
        key={key}
        meeting={meeting}
        now={now}
        onSaved={(input) => {
          close()
          setNote(savedOutside(input, now))
        }}
        onCancel={close}
        onDelete={ask}
        onReload={reload}
      />
    )
  }

  return (
    <div className="kin-cal-upcoming">
      <KinSectionHead id="calendar" label="Upcoming">
        {canChange && !folded && open?.meeting !== null ? (
          <button
            type="button"
            className="kin-rem-add"
            aria-label="Add an event"
            onClick={() => show(null)}
          >
            <Plus className="size-3.5" />
            Add
          </button>
        ) : null}
      </KinSectionHead>
      {folded ? null : (
        <>
          {panel()}
          {note ? (
            <div className="kin-rem-hint" role="status">
              {note}
            </div>
          ) : null}
          {days.length === 0 ? (
            <div className="kin-empty">
              {known ? `Nothing planned until ${listedUntil(now)}.` : 'Kin reads your calendar…'}
            </div>
          ) : (
            <div className="kin-cal-agenda" role="list" aria-label="Upcoming events">
              {days.map((day) => (
                <div key={day.key} className="kin-cal-day" role="listitem">
                  <div className="kin-cal-day-head">
                    {day.label}
                    {shortDate(day.key) !== day.label ? (
                      <span className="kin-cal-day-date"> {shortDate(day.key)}</span>
                    ) : null}
                  </div>
                  {day.items.map((m) => (
                    <AgendaRow
                      key={m.key}
                      meeting={m}
                      open={open?.meeting?.id === m.id}
                      onOpen={canChange ? () => show(m) : undefined}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
