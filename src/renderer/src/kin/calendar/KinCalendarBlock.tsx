// Kin feature (c1): the top of the Today column. Connected, it counts down to the next meeting and
// lists the rest of today's; otherwise it shows the clock and how to connect Google Calendar.
import { MoreHorizontal, RefreshCw, Video } from 'lucide-react'
import type { KinCalendarState, KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { kinClockParts } from '../../../../shared/kin/kin-time'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { addDays, formatClock, formatDay, startOfDay } from '../reminders/kin-reminder-time'
import { agendaDays } from './kin-agenda'
import { joinKinMeeting, kinCalendarAction, useKinCalendar } from './use-kin-calendar'
import { useKinNow } from '../use-kin-now'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'

/** A meeting after today and further away than this shows the clock instead of a countdown. */
const COUNTDOWN_MAX_MS = 12 * 60 * 60 * 1000

/** Scrollable list of the rest of this month, grouped by day. */
function MonthAgenda({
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

/** Big clock with seconds. Ticks on its own, so the rest of the column still renders once a minute. */
function Clock(): React.JSX.Element {
  // 250 ms keeps each second change within a quarter second of the real one.
  const now = useKinNow(250)
  const clock = kinClockParts(now)
  const seconds = String(new Date(now).getSeconds()).padStart(2, '0')
  return (
    <div className="kin-big tabular-nums">
      {clock.time}
      <span className="kin-big-seconds">:{seconds}</span>
      <small className="kin-big-period">{clock.period}</small>
    </div>
  )
}

function Countdown({ ms }: { ms: number }): React.JSX.Element {
  const minutes = Math.max(0, Math.ceil(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return (
    <div className="kin-big tabular-nums">
      {hours > 0 ? (
        <>
          {hours}
          <small className="kin-big-period">h</small>{' '}
        </>
      ) : null}
      {hours === 0 || rest > 0 ? (
        <>
          {rest}
          <small className="kin-big-period">min</small>
        </>
      ) : null}
    </div>
  )
}

function JoinButton({ meeting }: { meeting: KinMeeting }): React.JSX.Element | null {
  if (!meeting.joinUrl) {
    return null
  }
  return (
    <Button size="sm" className="kin-cal-join" onClick={() => joinKinMeeting(meeting.key)}>
      <Video className="size-4" />
      Join
    </Button>
  )
}

function Featured({
  meeting,
  now,
  live
}: {
  meeting: KinMeeting
  now: number
  live: boolean
}): React.JSX.Element {
  const where = meeting.joinUrl ? 'Video call' : meeting.location
  return (
    <div className="kin-cal-featured">
      <div className="min-w-0 flex-1">
        <div className="kin-cal-title" title={meeting.title}>
          {meeting.title}
        </div>
        <div className="kin-cal-sub tabular-nums">
          {live
            ? `Ends ${formatClock(meeting.endMs)}`
            : `${formatDay(meeting.startMs, now)} ${formatClock(meeting.startMs)}`}
          {where ? ` · ${where}` : ''}
        </div>
      </div>
      <JoinButton meeting={meeting} />
    </div>
  )
}

function Connected({
  state,
  now
}: {
  state: Extract<KinCalendarState, { status: 'connected' }>
  now: number
}): React.JSX.Element {
  const endOfToday = addDays(startOfDay(now), 1)
  const timed = state.meetings.filter((m) => !m.allDay && m.endMs > now)
  const live = timed.find((m) => m.startMs <= now)
  const next = timed.find((m) => m.startMs > now)
  const featured = live ?? next
  const showCountdown =
    !live &&
    next !== undefined &&
    (next.startMs < endOfToday || next.startMs - now <= COUNTDOWN_MAX_MS)
  return (
    <>
      <div className="kin-label">
        {live ? 'In a meeting now' : showCountdown ? 'Next meeting in' : 'No more meetings today'}
      </div>
      {showCountdown && next ? <Countdown ms={next.startMs - now} /> : <Clock />}
      {featured && (live || showCountdown || featured.startMs < addDays(endOfToday, 1)) ? (
        <Featured meeting={featured} now={now} live={featured === live} />
      ) : null}
      <MonthAgenda meetings={state.meetings} now={now} />
      {state.error ? <div className="kin-cal-note is-error">{state.error}</div> : null}
    </>
  )
}

function NotConnected({
  state
}: {
  state: Exclude<KinCalendarState, { status: 'connected' }>
}): React.JSX.Element {
  let body: React.ReactNode
  switch (state.status) {
    case 'unsupported':
      body = (
        <div className="kin-cal-note">
          Windows encryption is not available, so Kin can’t keep a calendar sign-in.
        </div>
      )
      break
    case 'signing-in':
      body = (
        <div className="kin-cal-actions">
          <span className="kin-cal-note">Finish the sign-in in your browser…</span>
          <Button size="sm" variant="ghost" onClick={() => kinCalendarAction('cancel')}>
            Cancel
          </Button>
        </div>
      )
      break
    case 'reconnect':
      body = (
        <>
          <div className="kin-cal-note is-error">{state.reason}</div>
          <div className="kin-cal-actions">
            <Button size="sm" onClick={() => kinCalendarAction('connect')}>
              Connect again
            </Button>
          </div>
        </>
      )
      break
    case 'disconnected':
      body = (
        <>
          <div className="kin-cal-note">
            Connect Google Calendar to get an alert 10 minutes before each meeting.
          </div>
          <div className="kin-cal-actions">
            <Button
              size="sm"
              onClick={() => kinCalendarAction(state.hasApp ? 'connect' : 'choose-app')}
            >
              Connect Google Calendar
            </Button>
          </div>
          {!state.hasApp ? (
            <div className="kin-cal-note">Asks for your Google app file (.json) first.</div>
          ) : null}
          {state.error ? <div className="kin-cal-note is-error">{state.error}</div> : null}
        </>
      )
      break
  }
  return (
    <>
      <Clock />
      {body}
    </>
  )
}

export function KinCalendarBlock({ now }: { now: number }): React.JSX.Element {
  const state = useKinCalendar()
  const date = new Date(now).toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  })
  const menu = state.status === 'connected' || state.status === 'reconnect'
  return (
    <section className="kin-block" aria-label="Calendar">
      <div className="kin-rem-head">
        <span className="kin-label">{date}</span>
        {menu ? (
          <button
            type="button"
            className="kin-rem-more kin-cal-menu"
            aria-label="Refresh calendar"
            title="Refresh calendar"
            onClick={() => kinCalendarAction('refresh')}
          >
            <RefreshCw className="size-4" />
          </button>
        ) : null}
        {menu ? (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="kin-rem-more kin-cal-menu"
                aria-label="Calendar options"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              {state.status === 'connected' && state.email ? (
                <div className="px-2 py-1.5 text-xs text-muted-foreground">{state.email}</div>
              ) : null}
              <DropdownMenuItem onSelect={() => kinCalendarAction('refresh')}>
                Refresh now
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => kinCalendarAction('choose-app')}>
                Change Google app file
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => kinCalendarAction('disconnect')}
              >
                Disconnect
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      {state.status === 'connected' ? (
        <Connected state={state} now={now} />
      ) : (
        <NotConnected state={state} />
      )}
    </section>
  )
}
