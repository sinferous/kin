// Kin calendar: the day and time fields of the event form, with one-click moves.
import { draftMoves, draftTimes, moveDraftStart, type KinEventDraft } from './kin-event-draft'

type Props = { draft: KinEventDraft; now: number; onChange: (draft: KinEventDraft) => void }

export function KinEventDates({ draft, now, onChange }: Props): React.JSX.Element {
  const { allDay, spansDays } = draft
  const startDate = (
    <input
      type="date"
      className="kin-rem-input"
      value={draft.startDate}
      onChange={(event) => onChange(moveDraftStart(draft, { startDate: event.target.value }))}
      aria-label={allDay || spansDays ? 'First day' : 'Day'}
    />
  )
  const endDate = (
    <input
      type="date"
      className="kin-rem-input"
      value={draft.endDate}
      min={draft.startDate}
      onChange={(event) => onChange({ ...draft, endDate: event.target.value })}
      aria-label="Last day"
    />
  )
  const startTime = (
    <input
      type="time"
      className="kin-rem-input"
      value={draft.startTime}
      onChange={(event) => onChange(moveDraftStart(draft, { startTime: event.target.value }))}
      aria-label="Starts"
    />
  )
  const endTime = (
    <input
      type="time"
      className="kin-rem-input"
      value={draft.endTime}
      onChange={(event) => onChange({ ...draft, endTime: event.target.value })}
      aria-label="Ends"
    />
  )
  const filled = draft.startDate && draft.endDate && draft.startTime && draft.endTime
  return (
    <>
      <div className="kin-event-dates">
        {allDay ? (
          <>
            <span>First day</span>
            {startDate}
            <span>Last day</span>
            {endDate}
          </>
        ) : spansDays ? (
          <>
            <span>First day</span>
            {startDate}
            <span>Starts</span>
            {startTime}
            <span>Last day</span>
            {endDate}
            <span>Ends</span>
            {endTime}
          </>
        ) : (
          <>
            <span>Day</span>
            {startDate}
            <span>Starts</span>
            {startTime}
            <span>Ends</span>
            {endTime}
          </>
        )}
      </div>
      {filled && !draftTimes(draft) ? (
        <div className="kin-rem-hint is-error" role="alert">
          The end is before the start.
        </div>
      ) : null}
      <div className="kin-chips">
        {draftMoves(draft, now).map((move) => (
          <button
            key={move.label}
            type="button"
            className="kin-chip"
            onClick={() => onChange(moveDraftStart(draft, move.to))}
          >
            {move.label}
          </button>
        ))}
      </div>
    </>
  )
}
