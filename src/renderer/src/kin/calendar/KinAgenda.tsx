// Kin calendar: the events of the next weeks, grouped by day, in the Today column.
import { Video } from 'lucide-react'
import type { KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'
import { formatClock } from '../reminders/kin-reminder-time'
import { agendaDays } from './kin-agenda'
import { joinKinMeeting } from './use-kin-calendar'

/** Scrollable list of the rest of this month, grouped by day. */
export function KinAgenda({
  meetings,
  now
}: {
  meetings: readonly KinMeeting[]
  now: number
}): React.JSX.Element | null {
  const days = agendaDays(meetings, now)
  const folded = useKinFolded('calendar')
  const dateText = (at: number): string =>
    new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })
  if (days.length === 0) {
    return null
  }
  return (
    <div className="kin-cal-upcoming">
      <KinSectionHead id="calendar" label="Upcoming" />
      {folded ? null : (
        <div className="kin-cal-agenda" role="list" aria-label="This month">
          {days.map((day) => (
            <div key={day.key} className="kin-cal-day" role="listitem">
              <div className="kin-cal-day-head">
                {day.label}
                {dateText(day.key) !== day.label ? (
                  <span className="kin-cal-day-date"> {dateText(day.key)}</span>
                ) : null}
              </div>
              {day.items.map((m) => (
                <div
                  key={m.key}
                  className={
                    m.allDay ? 'kin-rem kin-cal-event is-all-day' : 'kin-rem kin-cal-event'
                  }
                >
                  <span className="kin-rem-when tabular-nums">
                    {m.allDay ? 'All day' : formatClock(m.startMs)}
                  </span>
                  <span className="kin-rem-title" title={m.title}>
                    {m.title}
                  </span>
                  {m.joinUrl ? (
                    <button
                      type="button"
                      className="kin-rem-more"
                      aria-label={`Join ${m.title}`}
                      onClick={() => joinKinMeeting(m.key)}
                    >
                      <Video className="size-4" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
