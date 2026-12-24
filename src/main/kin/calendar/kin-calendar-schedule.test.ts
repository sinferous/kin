import { describe, expect, it } from 'vitest'
import {
  describeMeetingAlert,
  dueMeetingAlerts,
  nextMeetingAlertAt,
  recentAlertKeys,
  toMeetings
} from './kin-calendar-schedule'

const MIN = 60_000
const T0 = Date.parse('2026-12-07T10:00:00Z')

const event = (id: string, startMs: number, extra: object = {}) => ({
  id,
  summary: `Meeting ${id}`,
  start: { dateTime: new Date(startMs).toISOString() },
  end: { dateTime: new Date(startMs + 30 * MIN).toISOString() },
  ...extra
})

describe('toMeetings', () => {
  it('drops cancelled and declined events, sorts by start, keeps the Meet link', () => {
    const meetings = toMeetings([
      event('b', T0 + 60 * MIN, { hangoutLink: 'https://meet.google.com/abc-defg-hij' }),
      event('a', T0 + 30 * MIN),
      event('c', T0, { status: 'cancelled' }),
      event('d', T0, { attendees: [{ self: true, responseStatus: 'declined' }] })
    ])
    expect(meetings.map((m) => m.title)).toEqual(['Meeting a', 'Meeting b'])
    expect(meetings[1].joinUrl).toBe('https://meet.google.com/abc-defg-hij')
    expect(meetings[0].joinUrl).toBeNull()
  })

  it('takes a video entry point and refuses non-https links', () => {
    const [zoom, bad] = toMeetings([
      event('z', T0, {
        conferenceData: { entryPoints: [{ entryPointType: 'video', uri: 'https://zoom.us/j/1' }] }
      }),
      event('x', T0 + MIN, { hangoutLink: 'javascript:alert(1)' })
    ])
    expect(zoom.joinUrl).toBe('https://zoom.us/j/1')
    expect(bad.joinUrl).toBeNull()
  })

  it('marks all-day events', () => {
    const [day] = toMeetings([
      { id: 'h', start: { date: '2026-12-07' }, end: { date: '2026-12-08' } }
    ])
    expect(day.allDay).toBe(true)
  })
})

describe('what the user can do with an event', () => {
  const read = (extra: object) => toMeetings([event('a', T0, extra)])[0]

  it.each([
    ['made it', { organizer: { self: true } }, 'you', true],
    ['sees no organizer', {}, 'you', true],
    ['is a guest', { organizer: {} }, 'other', false],
    ['is a guest who may change it', { organizer: {}, guestsCanModify: true }, 'other', true],
    [
      'has a birthday of Google',
      { organizer: { self: true }, eventType: 'birthday' },
      'google',
      false
    ],
    ['has a locked copy', { organizer: {}, locked: true, guestsCanModify: true }, 'google', false]
  ])('knows it when the user %s', (_who, extra, owner, canChange) => {
    expect(read(extra)).toMatchObject({ owner, canChange })
  })

  it('counts the other people, and not the room', () => {
    const attendees = [{ self: true }, {}, {}, { resource: true }]
    expect(read({ attendees }).guests).toBe(2)
  })

  it('opens only a page of Google Calendar', () => {
    const page = 'https://www.google.com/calendar/event?eid=1'
    expect(read({ htmlLink: page }).webUrl).toBe(page)
    expect(read({ htmlLink: 'https://www.google.com.evil.example/' }).webUrl).toBeNull()
    expect(read({ htmlLink: 'http://www.google.com/calendar/' }).webUrl).toBeNull()
  })

  it('gives a new version for each change that the user can see', () => {
    const { version } = read({})
    expect(read({ hangoutLink: 'https://meet.google.com/a' }).version).toBe(version)
    for (const extra of [{ summary: 'B' }, { location: 'Room 2' }, { attendees: [{}] }]) {
      expect(read(extra).version).not.toBe(version)
    }
    expect(toMeetings([event('a', T0 + MIN)])[0].version).not.toBe(version)
  })
})

describe('alerts', () => {
  const meetings = toMeetings([event('a', T0 + 30 * MIN), event('b', T0 + 120 * MIN)])

  it('fires 10 minutes before, once', () => {
    expect(dueMeetingAlerts(meetings, new Set(), T0 + 19 * MIN)).toEqual([])
    const due = dueMeetingAlerts(meetings, new Set(), T0 + 20 * MIN)
    expect(due.map((a) => a.meeting.title)).toEqual(['Meeting a'])
    expect(due[0].late).toBe(false)
    expect(dueMeetingAlerts(meetings, new Set([meetings[0].key]), T0 + 21 * MIN)).toEqual([])
  })

  it('still alerts shortly after the start, marked late, then gives up', () => {
    expect(dueMeetingAlerts(meetings, new Set(), T0 + 33 * MIN)[0].late).toBe(true)
    expect(dueMeetingAlerts(meetings, new Set(), T0 + 36 * MIN)).toEqual([])
  })

  it('a moved meeting alerts again', () => {
    const moved = toMeetings([event('a', T0 + 45 * MIN)])
    expect(dueMeetingAlerts(moved, new Set([meetings[0].key]), T0 + 35 * MIN)).toHaveLength(1)
  })

  it('next alert time skips fired ones and all-day events', () => {
    expect(nextMeetingAlertAt(meetings, new Set(), T0)).toBe(T0 + 20 * MIN)
    expect(nextMeetingAlertAt(meetings, new Set([meetings[0].key]), T0)).toBe(T0 + 110 * MIN)
    const allDay = toMeetings([
      { id: 'h', start: { date: '2026-12-07' }, end: { date: '2026-12-08' } }
    ])
    expect(nextMeetingAlertAt(allDay, new Set(), T0)).toBeNull()
  })

  it('forgets shown alerts older than a day', () => {
    const kept = recentAlertKeys([`a|${T0 - 25 * 60 * MIN}`, `b|${T0 - MIN}`, 'junk'], T0)
    expect([...kept]).toEqual([`b|${T0 - MIN}`])
  })

  it('describes the alert', () => {
    const [m] = toMeetings([
      event('a', T0 + 10 * MIN, { hangoutLink: 'https://meet.google.com/x' })
    ])
    const text = describeMeetingAlert({ meeting: m, late: false }, T0)
    expect(text.title).toBe('Meeting a')
    expect(text.body).toMatch(/^In 10 min · .* · click to join$/)
  })
})
