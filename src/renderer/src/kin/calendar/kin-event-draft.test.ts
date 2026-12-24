import { describe, expect, it } from 'vitest'
import { kinMeeting } from '../../../../shared/kin/testing/kin-meeting.test-fixture'
import {
  draftInput,
  draftMoves,
  draftTimes,
  eventDraft,
  moveDraftStart,
  newEventDraft,
  setDraftAllDay
} from './kin-event-draft'

const at = (day: number, hour = 0, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()
const NOW = at(24, 9, 40)
const event = (start: number, end: number, more = {}) =>
  eventDraft(kinMeeting(start, { endMs: end, ...more }))

describe('the event form', () => {
  it('starts a new event at the next full hour of the local clock', () => {
    const draft = newEventDraft(NOW)
    expect(draftTimes(draft)).toEqual({ startMs: at(24, 10), endMs: at(24, 11) })
    expect(draftTimes(newEventDraft(at(24, 23, 5)))).toEqual({
      startMs: at(25),
      endMs: at(25, 1)
    })
  })

  it('gives back the same event when nothing changed', () => {
    const same = [
      kinMeeting(at(24, 10), { location: 'Room 2' }),
      // Over midnight, more than a day, no length, one whole day, three whole days.
      kinMeeting(at(24, 23), { endMs: at(25, 1) }),
      kinMeeting(at(24, 9), { endMs: at(26, 17) }),
      kinMeeting(at(24, 10), { endMs: at(24, 10) }),
      kinMeeting(at(24), { allDay: true, endMs: at(25) }),
      kinMeeting(at(24), { allDay: true, endMs: at(27) })
    ]
    for (const meeting of same) {
      const { title, startMs, endMs, allDay, location } = meeting
      expect(draftInput(eventDraft(meeting))).toEqual({
        title,
        startMs,
        endMs,
        allDay,
        location: location ?? ''
      })
    }
  })

  it('shows no title for an event without one', () => {
    expect(eventDraft(kinMeeting(NOW, { title: '(No title)' })).title).toBe('')
  })

  it('keeps the length when the start moves', () => {
    const talk = event(at(24, 10), at(24, 11, 30))
    expect(draftTimes(moveDraftStart(talk, { startTime: '23:00' }))).toEqual({
      startMs: at(24, 23),
      endMs: at(25, 0, 30)
    })
    const fair = event(at(24, 9), at(26, 17))
    expect(draftTimes(moveDraftStart(fair, { startDate: '2026-12-28' }))).toEqual({
      startMs: at(28, 9),
      endMs: at(30, 17)
    })
    const trip = event(at(24), at(27), { allDay: true })
    expect(draftTimes(moveDraftStart(trip, { startDate: '2026-12-30' }))).toEqual({
      startMs: at(30),
      endMs: at(33)
    })
  })

  it('waits while the user types a date', () => {
    const empty = moveDraftStart(event(at(24, 10), at(24, 11)), { startDate: '' })
    expect(draftInput(empty)).toBeNull()
    expect(draftMoves(empty, NOW)).toEqual([])
    expect(draftTimes(moveDraftStart(empty, { startDate: '2026-12-29' }))).toEqual({
      startMs: at(29, 10),
      endMs: at(29, 11)
    })
  })

  it('reads an end before the start as the next day, but only for a short event', () => {
    const party = { ...event(at(24, 20), at(24, 22)), endTime: '01:00' }
    expect(draftTimes(party)).toEqual({ startMs: at(24, 20), endMs: at(25, 1) })
    const fair = { ...event(at(24, 9), at(26, 17)), endDate: '2026-12-23' }
    expect(draftTimes(fair)).toBeNull()
    const trip = { ...event(at(24), at(27), { allDay: true }), endDate: '2026-12-23' }
    expect(draftTimes(trip)).toBeNull()
  })

  it('changes between times and whole days', () => {
    const party = setDraftAllDay(event(at(24, 20), at(25, 1)), true)
    expect(draftTimes(party)).toEqual({ startMs: at(24), endMs: at(25) })
    expect(draftTimes(setDraftAllDay(party, false))).toEqual({
      startMs: at(24, 20),
      endMs: at(25, 1)
    })

    const trip = setDraftAllDay(event(at(24), at(27), { allDay: true }), false)
    expect(trip.spansDays).toBe(true)
    expect(draftTimes(trip)).toEqual({ startMs: at(24, 9), endMs: at(26, 10) })
    expect(draftTimes(setDraftAllDay(trip, true))).toEqual({ startMs: at(24), endMs: at(27) })
  })

  it('offers moves that do something', () => {
    const today = event(at(24, 23, 30), at(25, 0, 30))
    const after = (label: string) => {
      const move = draftMoves(today, NOW).find((each) => each.label === label)
      return move && draftTimes(moveDraftStart(today, move.to))
    }
    expect(after('1 hour later')).toEqual({ startMs: at(25, 0, 30), endMs: at(25, 1, 30) })
    expect(after('Tomorrow')).toEqual({ startMs: at(25, 23, 30), endMs: at(26, 0, 30) })
    expect(after('Next week')).toEqual({ startMs: at(31, 23, 30), endMs: at(32, 0, 30) })
    const labels = (draft: typeof today) => draftMoves(draft, NOW).map((move) => move.label)
    expect(labels(event(at(25, 10), at(25, 11)))).toEqual(['1 hour later', 'Next week'])
    expect(labels(event(at(24), at(25), { allDay: true }))).toEqual(['Tomorrow', 'Next week'])
  })
})
