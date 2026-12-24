// Kin: a made-up event for tests.
import type { KinMeeting } from '../kin-calendar-types'

export function kinMeeting(startMs: number, more: Partial<KinMeeting> = {}): KinMeeting {
  return {
    key: `event|${startMs}`,
    id: 'event',
    version: 'v1',
    title: 'Event',
    startMs,
    endMs: startMs + 30 * 60_000,
    allDay: false,
    joinUrl: null,
    webUrl: null,
    location: null,
    owner: 'you',
    canChange: true,
    repeats: false,
    guests: 0,
    ...more
  }
}
