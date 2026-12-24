// Kin morning card: on top of the Today column after a night or a long absence.
import '../kin-morning.css'
import { useState } from 'react'
import { CalendarDays, Check, CircleHelp, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { isKinNightActive } from '../../../../shared/kin/kin-night-queue'
import { kinDayLine, kinGreeting, type KinMorningRow } from '../../../../shared/kin/kin-morning'
import { useKinCalendar } from '../calendar/use-kin-calendar'
import { openKinChat } from '../inbox/kin-chat-send'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { useKinNightStore } from '../night/kin-night-store'
import { formatDayInText } from '../reminders/kin-reminder-time'
import { useKinReminders } from '../reminders/use-kin-reminders'
import { useKinTasks } from '../tasks/use-kin-tasks'
import { closeKinMorning } from './kin-away-store'
import { useKinMorning } from './use-kin-morning'

const ICONS = { waits: CircleHelp, failed: TriangleAlert, done: Check }
/** More rows would push the next meeting off the screen. */
const SHORT_ROWS = 5

/** The chat, or the list of the night when the chat is closed. */
function open(row: KinMorningRow): void {
  if (!row.chat || !openKinChat(row.chat)) {
    useKinInboxStore.getState().show('night')
  }
}

function Row({ row }: { row: KinMorningRow }): React.JSX.Element {
  const Icon = ICONS[row.state]
  return (
    <li>
      <button
        type="button"
        className={cn('kin-morning-row', `is-${row.state}`)}
        title={row.title}
        onClick={() => open(row)}
      >
        <span className="kin-morning-mark" aria-hidden="true">
          <Icon className="size-3" />
        </span>
        <span className="min-w-0">
          <span className="kin-morning-title">{row.title}</span>
          {row.why ? <span className="kin-morning-why">{row.why}</span> : null}
        </span>
      </button>
    </li>
  )
}

export function KinMorningCard({ now }: { now: number }): React.JSX.Element | null {
  const morning = useKinMorning()
  const works = useKinNightStore((s) => isKinNightActive(s.night))
  const calendar = useKinCalendar()
  const reminders = useKinReminders()
  const google = useKinTasks()
  const [all, setAll] = useState(false)
  if (!morning) {
    return null
  }
  const { rows, needs, done, away } = morning
  const greeting = kinGreeting(away.to)
  const meetings = calendar.status === 'connected' ? calendar.meetings : null
  const tasks = google.status === 'on' ? google.tasks : []
  const hidden = rows.length > SHORT_ROWS && !all ? rows.length - SHORT_ROWS + 1 : 0
  return (
    <section className="kin-morning" aria-label={greeting}>
      <div className="kin-morning-head">
        <h2>{greeting}</h2>
        <button
          type="button"
          className="kin-icon-btn"
          aria-label="Put the card away"
          title="Put the card away"
          onClick={closeKinMorning}
        >
          <X className="size-4" />
        </button>
      </div>
      <p className="kin-morning-since">
        Since {formatDayInText(away.from, away.to).replace('today, ', '')}
        {works ? '. The night queue still works.' : ''}
      </p>
      {rows.length > 0 ? (
        <>
          <p className="kin-morning-counts">
            {needs > 0 ? (
              <span className="is-needs">
                <b className="tabular-nums">{needs}</b> {needs === 1 ? 'needs you' : 'need you'}
              </span>
            ) : null}
            {done > 0 ? (
              <span className="is-done">
                <b className="tabular-nums">{done}</b> done
              </span>
            ) : null}
          </p>
          <ul className="kin-morning-rows">
            {rows.slice(0, rows.length - hidden).map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </ul>
          {hidden > 0 || all ? (
            <button type="button" className="kin-morning-all" onClick={() => setAll(!all)}>
              {all ? 'Show less' : `${hidden} more`}
            </button>
          ) : null}
        </>
      ) : (
        <p className="kin-morning-none">Nothing waits for you.</p>
      )}
      <p className="kin-morning-day">
        <CalendarDays className="size-4" aria-hidden="true" />
        {kinDayLine({ now, meetings, reminders, tasks })}
      </p>
    </section>
  )
}
