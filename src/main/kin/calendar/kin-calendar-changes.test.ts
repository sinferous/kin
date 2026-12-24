import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type {
  KinEventInput,
  KinEventResult,
  KinMeeting
} from '../../../shared/kin/kin-calendar-types'
import { setKinGoogleStandIn } from '../google/kin-google-api'
import {
  KinGoogleStandIn,
  READ_ONLY,
  refuse,
  type StandInCall
} from '../google/testing/kin-google-stand-in.test-fixture'
import { runKinEventChange } from './kin-calendar-changes'
import { fetchPrimaryEvents } from './kin-calendar-google'
import { toMeetings } from './kin-calendar-schedule'

const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
const HOUR = 60 * 60_000
const at = (day: number, hour = 0, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()
const NOW = at(24, 9)
const GUESTS = [
  { email: 'me@example.com', self: true },
  { email: 'ana@example.com' },
  { email: 'ben@example.com' }
]

let google: KinGoogleStandIn
const signedIn = async (): Promise<string> => google.access(EVENTS)

beforeEach(async () => {
  google = await new KinGoogleStandIn().start()
  setKinGoogleStandIn(google.url)
})
afterEach(async () => {
  setKinGoogleStandIn(undefined)
  await google.stop()
})

/** The event as the user sees it in Kin. */
async function see(id: string): Promise<KinMeeting> {
  const { items } = await fetchPrimaryEvents(signedIn, NOW)
  const found = toMeetings(items).find((m) => m.id === id)
  if (!found) {
    throw new Error(`Kin does not show ${id}.`)
  }
  return found
}
const change = (
  seen: KinMeeting,
  more: Partial<KinEventInput>,
  emailGuests = false
): Promise<KinEventResult> =>
  runKinEventChange(signedIn, {
    type: 'change',
    id: seen.id,
    version: seen.version,
    emailGuests,
    input: {
      title: seen.title,
      startMs: seen.startMs,
      endMs: seen.endMs,
      allDay: seen.allDay,
      location: seen.location ?? '',
      ...more
    }
  })
const remove = (seen: KinMeeting, emailGuests = false): Promise<KinEventResult> =>
  runKinEventChange(signedIn, {
    type: 'delete',
    id: seen.id,
    version: seen.version,
    emailGuests
  })
const add = (id: string, input: Partial<KinEventInput>): Promise<KinEventResult> =>
  runKinEventChange(signedIn, {
    type: 'add',
    id,
    input: {
      title: 'Lunch',
      startMs: at(25, 13),
      endMs: at(25, 14),
      allDay: false,
      location: '',
      ...input
    }
  })
const writes = (): StandInCall[] => google.calls.filter((call) => call.method !== 'GET')
/** Does something in Google in the moment between Kin's look and Kin's change. */
const inBetween = (what: () => void): void => {
  google.before = (call) => {
    if (call.method === 'PATCH' || call.method === 'DELETE') {
      google.before = null
      what()
    }
  }
}

describe('to add an event', () => {
  it('sends the time, the time zone and the place', async () => {
    expect(await add('abcde', { location: 'Cafe' })).toEqual({ ok: true })
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(google.events.get('abcde')).toMatchObject({
      summary: 'Lunch',
      location: 'Cafe',
      start: { dateTime: new Date(at(25, 13)).toISOString(), timeZone: zone },
      end: { dateTime: new Date(at(25, 14)).toISOString(), timeZone: zone }
    })
    expect(await see('abcde')).toMatchObject({ owner: 'you', canChange: true, repeats: false })
  })

  it('adds a trip of two whole days', async () => {
    await add('abcde', { allDay: true, startMs: at(26), endMs: at(28) })
    expect(google.events.get('abcde')).toMatchObject({
      start: { date: '2026-12-26' },
      end: { date: '2026-12-28' }
    })
    expect(await see('abcde')).toMatchObject({ allDay: true, startMs: at(26), endMs: at(28) })
  })

  it('does not add it twice when the first answer got lost', async () => {
    await add('abcde', {})
    expect(await add('abcde', { title: 'Late lunch' })).toEqual({ ok: true })
    expect([...google.events.values()].map((event) => event.summary)).toEqual(['Late lunch'])
  })
})

describe('to change an event', () => {
  it('sends only what is different, so the rest stays', async () => {
    const more = { description: 'Bring the plan', attendees: GUESTS, location: 'Room 2' }
    google.put('review', at(24, 11), more)
    expect(await change(await see('review'), { title: 'Design review' })).toEqual({ ok: true })
    expect(writes().map((call) => call.body)).toEqual([{ summary: 'Design review' }])
    expect(google.events.get('review')).toMatchObject({ ...more, summary: 'Design review' })
  })

  it('moves it and keeps its own time zone', async () => {
    google.put('review', at(24, 11))
    await change(await see('review'), { startMs: at(25, 15), endMs: at(25, 16) })
    expect(google.events.get('review')).toMatchObject({
      summary: 'review',
      start: { dateTime: new Date(at(25, 15)).toISOString(), timeZone: 'Asia/Kolkata' },
      end: { dateTime: new Date(at(25, 16)).toISOString(), timeZone: 'Asia/Kolkata' }
    })
  })

  it('takes the place away', async () => {
    google.put('review', at(24, 11), { location: 'Room 2' })
    await change(await see('review'), { location: '' })
    expect((await see('review')).location).toBeNull()
  })

  it('makes it all day, and back', async () => {
    google.put('review', at(24, 11))
    const day = { allDay: true, startMs: at(24), endMs: at(25) }
    expect(await change(await see('review'), day)).toEqual({ ok: true })
    expect(google.events.get('review')?.start).toEqual({ date: '2026-12-24' })
    const hour = { allDay: false, startMs: at(24, 16), endMs: at(24, 17) }
    expect(await change(await see('review'), hour)).toEqual({ ok: true })
    expect(await see('review')).toMatchObject(hour)
  })

  it('changes one day of a repeated event, and not the others', async () => {
    google.put('standup_24', at(24, 10), { recurringEventId: 'standup', summary: 'Stand-up' })
    google.put('standup_25', at(25, 10), { recurringEventId: 'standup', summary: 'Stand-up' })
    const before = { ...google.events.get('standup_25') }
    const seen = await see('standup_24')
    expect(seen.repeats).toBe(true)
    await change(seen, { startMs: at(24, 12), endMs: at(24, 12, 30) })
    expect(writes().map((call) => call.path)).toEqual([
      '/calendar/v3/calendars/primary/events/standup_24'
    ])
    expect(google.events.get('standup_25')).toEqual(before)
  })

  it('emails the guests only when the user says so', async () => {
    google.put('review', at(24, 11), { attendees: GUESTS })
    expect((await see('review')).guests).toBe(2)
    await change(await see('review'), { title: 'Review 2' })
    expect(google.mails).toEqual([])
    await change(await see('review'), { title: 'Review 3' }, true)
    expect(google.mails).toEqual([{ event: 'review', to: 'all' }])
  })

  it('sends nothing when Google has it already', async () => {
    google.put('review', at(24, 11), { attendees: GUESTS })
    const seen = await see('review')
    google.put('review', at(24, 11), { attendees: GUESTS, summary: 'Review 2' })
    expect(await change(seen, { title: 'Review 2' }, true)).toEqual({ ok: true })
    expect(writes()).toEqual([])
  })
})

describe('when the event changes in Google at the same time', () => {
  const refused = {
    ok: false,
    reason: 'changed',
    message: 'It changed in Google at the same time.'
  }

  it('does not overwrite a change from after the user looked', async () => {
    google.put('review', at(24, 11))
    const seen = await see('review')
    google.put('review', at(24, 14))
    expect(await change(seen, { title: 'Review 2' })).toEqual(refused)
    expect(writes()).toEqual([])
    expect(google.events.get('review')?.summary).toBe('review')
  })

  it('does not overwrite a change of the last moment', async () => {
    google.put('review', at(24, 11))
    const seen = await see('review')
    inBetween(() => google.put('review', at(24, 11), { summary: 'Cancelled?' }))
    expect(await change(seen, { title: 'Review 2' })).toEqual(refused)
    expect(google.events.get('review')?.summary).toBe('Cancelled?')
  })

  it('saves when the change is one that the user does not see', async () => {
    google.put('review', at(24, 11), { attendees: GUESTS })
    const seen = await see('review')
    const answered = GUESTS.map((guest) => ({ ...guest, responseStatus: 'accepted' }))
    inBetween(() => google.put('review', at(24, 11), { attendees: answered }))
    expect(await change(seen, { title: 'Review 2' })).toEqual({ ok: true })
    expect(google.events.get('review')).toMatchObject({ summary: 'Review 2', attendees: answered })
  })

  it('saves when Google refuses the version that it gave', async () => {
    google.put('standup_24', at(24, 10), { recurringEventId: 'standup' })
    const seen = await see('standup_24')
    google.before = (call) =>
      call.etag ? refuse(412, 'conditionNotMet', 'Precondition Failed') : undefined
    expect(await change(seen, { title: 'Stand-up' })).toEqual({ ok: true })
    expect(google.events.get('standup_24')?.summary).toBe('Stand-up')
  })

  it('says that a deleted event is gone', async () => {
    const event = google.put('review', at(24, 11))
    const seen = await see('review')
    google.events.set('review', { ...event, status: 'cancelled' })
    const gone = { ok: false, reason: 'gone', message: 'It is no longer in Google.' }
    expect(await change(seen, { title: 'Review 2' })).toEqual(gone)
    google.events.delete('review')
    expect(await change(seen, { title: 'Review 2' })).toEqual(gone)
  })
})

describe('to delete an event', () => {
  it('deletes one day of a repeated event, and not the others', async () => {
    google.put('standup_24', at(24, 10), { recurringEventId: 'standup' })
    google.put('standup_25', at(25, 10), { recurringEventId: 'standup' })
    expect(await remove(await see('standup_24'))).toEqual({ ok: true })
    await expect(see('standup_24')).rejects.toThrow()
    expect((await see('standup_25')).repeats).toBe(true)
  })

  it('tells the guests only when the user says so', async () => {
    google.put('review', at(24, 11), { attendees: GUESTS })
    google.put('lunch', at(24, 12), { attendees: GUESTS })
    expect(await remove(await see('review'))).toEqual({ ok: true })
    expect(google.mails).toEqual([])
    expect(await remove(await see('lunch'), true)).toEqual({ ok: true })
    expect(google.mails).toEqual([{ event: 'lunch', to: 'all' }])
  })

  it('is done when somebody deleted it already', async () => {
    const event = google.put('review', at(24, 11))
    const seen = await see('review')
    inBetween(() => google.events.set('review', { ...event, status: 'cancelled' }))
    expect(await remove(seen)).toEqual({ ok: true })
    expect(await remove(seen)).toEqual({ ok: true })
  })

  it('does not delete an event that is now another one', async () => {
    google.put('review', at(24, 11))
    const seen = await see('review')
    google.put('review', at(24, 11), { summary: 'Call with the bank' })
    expect(await remove(seen)).toMatchObject({ ok: false, reason: 'changed' })
    expect((await see('review')).title).toBe('Call with the bank')
  })
})

describe('when it does not work', () => {
  it('says that the old sign-in does not permit it', async () => {
    google.put('review', at(24, 11))
    const seen = await see('review')
    const readOnly = async (): Promise<string> => google.access(READ_ONLY)
    const { id, version } = seen
    expect(
      await runKinEventChange(readOnly, { type: 'delete', id, version, emailGuests: false })
    ).toEqual({
      ok: false,
      reason: 'error',
      message: 'The sign-in does not permit this in Google Calendar.'
    })
  })

  it('says that there is no connection', async () => {
    google.put('review', at(24, 11))
    const seen = await see('review')
    await google.stop()
    expect(await change(seen, { title: 'Review 2' })).toEqual({
      ok: false,
      reason: 'error',
      message: 'No connection to Google.'
    })
    await google.start()
  })

  it('sends nothing that is not complete', async () => {
    const incomplete = { ok: false, reason: 'error', message: 'This event is not complete.' }
    expect(await add('abcde', { endMs: at(25, 13) - HOUR })).toEqual(incomplete)
    expect(await add('abcde', { startMs: Number.NaN })).toEqual(incomplete)
    expect(await runKinEventChange(signedIn, null)).toEqual(incomplete)
    expect(google.calls).toEqual([])
  })
})
