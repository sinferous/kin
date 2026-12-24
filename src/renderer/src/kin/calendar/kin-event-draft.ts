// Kin calendar: what the event form holds, and the times that it makes. Pure, so it can be tested.
import {
  KIN_NO_TITLE,
  type KinEventInput,
  type KinMeeting
} from '../../../../shared/kin/kin-calendar-types'
import {
  addDays,
  fromInputs,
  startOfDay,
  toDateInput,
  toTimeInput
} from '../reminders/kin-reminder-time'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

export type KinEventDraft = {
  title: string
  location: string
  allDay: boolean
  /** The date and time fields, as the browser writes them. */
  startDate: string
  startTime: string
  /** The last day. For an event with times it counts only when `spansDays` is true. */
  endDate: string
  endTime: string
  /** An event with times that runs for a day or more, so the form asks for its last day. */
  spansDays: boolean
}

/** A new event starts at the next full hour and takes one hour. */
export function newEventDraft(now: number): KinEventDraft {
  const start = new Date(now)
  start.setHours(start.getHours() + 1, 0, 0, 0)
  const startMs = start.getTime()
  return {
    title: '',
    location: '',
    allDay: false,
    spansDays: false,
    ...timeFields(startMs, startMs + HOUR_MS)
  }
}

export function eventDraft(meeting: KinMeeting): KinEventDraft {
  const { allDay, startMs, endMs } = meeting
  return {
    title: meeting.title === KIN_NO_TITLE ? '' : meeting.title,
    location: meeting.location ?? '',
    allDay,
    spansDays: !allDay && endMs - startMs >= DAY_MS,
    ...(allDay
      ? {
          startDate: toDateInput(startMs),
          endDate: toDateInput(Math.max(startMs, addDays(endMs, -1))),
          // Only in use when the user gives the event a time.
          startTime: '09:00',
          endTime: '10:00'
        }
      : timeFields(startMs, endMs))
  }
}

function timeFields(
  startMs: number,
  endMs: number
): Pick<KinEventDraft, 'startDate' | 'startTime' | 'endDate' | 'endTime'> {
  return {
    startDate: toDateInput(startMs),
    startTime: toTimeInput(startMs),
    endDate: toDateInput(endMs),
    endTime: toTimeInput(endMs)
  }
}

/** The times of the draft, or null when a field is empty or the end is before the start. */
export function draftTimes(draft: KinEventDraft): { startMs: number; endMs: number } | null {
  const { allDay, startDate, endDate, spansDays } = draft
  const startMs = fromInputs(startDate, allDay ? '00:00' : draft.startTime)
  const end = fromInputs(
    allDay || spansDays ? endDate : startDate,
    allDay ? '00:00' : draft.endTime
  )
  if (startMs === null || end === null) {
    return null
  }
  if (allDay) {
    return end < startMs ? null : { startMs, endMs: addDays(end, 1) }
  }
  // 11 PM to 1 AM ends on the next day.
  const endMs = !spansDays && end < startMs ? addDays(end, 1) : end
  return endMs < startMs ? null : { startMs, endMs }
}

/** A new start moves the end too, so the event stays as long as it was. */
export function moveDraftStart(
  draft: KinEventDraft,
  start: Partial<Pick<KinEventDraft, 'startDate' | 'startTime'>>
): KinEventDraft {
  const moved = { ...draft, ...start }
  const old = draftTimes(draft)
  const startMs = fromInputs(moved.startDate, draft.allDay ? '00:00' : moved.startTime)
  if (!old || startMs === null) {
    return moved
  }
  if (draft.allDay) {
    const days = Math.round((old.endMs - old.startMs) / DAY_MS)
    return { ...moved, endDate: toDateInput(addDays(startMs, days - 1)) }
  }
  return { ...moved, ...timeFields(startMs, startMs + old.endMs - old.startMs), ...start }
}

export function setDraftAllDay(draft: KinEventDraft, allDay: boolean): KinEventDraft {
  if (allDay === draft.allDay) {
    return draft
  }
  // A party until 1 AM is one day, not two.
  const oneDay = !draft.allDay && !draft.spansDays
  return {
    ...draft,
    allDay,
    endDate: oneDay ? draft.startDate : draft.endDate,
    spansDays: !allDay && draft.endDate > draft.startDate
  }
}

export type KinEventMove = { label: string; to: Partial<KinEventDraft> }

/** One-click moves. The event keeps its length. */
export function draftMoves(draft: KinEventDraft, now: number): KinEventMove[] {
  const times = draftTimes(draft)
  if (!times) {
    return []
  }
  const { startMs } = times
  const later = startMs + HOUR_MS
  const tomorrow = toDateInput(addDays(startOfDay(now), 1))
  const moves: KinEventMove[] = [
    { label: 'Tomorrow', to: { startDate: tomorrow } },
    { label: 'Next week', to: { startDate: toDateInput(addDays(startMs, 7)) } }
  ]
  if (!draft.allDay) {
    moves.unshift({
      label: '1 hour later',
      to: { startDate: toDateInput(later), startTime: toTimeInput(later) }
    })
  }
  return moves.filter(({ to }) => to.startTime || to.startDate !== draft.startDate)
}

/** What Kin sends, or null when the form is not complete. */
export function draftInput(draft: KinEventDraft): KinEventInput | null {
  const times = draftTimes(draft)
  return (
    times && {
      ...times,
      title: draft.title.trim(),
      location: draft.location.trim(),
      allDay: draft.allDay
    }
  )
}
