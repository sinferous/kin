import { afterEach, describe, expect, it, vi } from 'vitest'
import { kinCalendarEnd } from '../../../shared/kin/kin-calendar-types'
import { kinMeeting } from '../../../shared/kin/testing/kin-meeting.test-fixture'
import { fetchPrimaryEvents } from './kin-calendar-google'
import { dueMeetingAlerts } from './kin-calendar-schedule'

const MIN = 60_000
const T0 = Date.parse('2026-12-10T10:00:00')

const item = (id: string) => ({
  id,
  summary: `Event ${id}`,
  start: { dateTime: new Date(T0).toISOString() },
  end: { dateTime: new Date(T0 + MIN).toISOString() }
})

function jsonResponse(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchPrimaryEvents', () => {
  it('follows nextPageToken and returns every page', async () => {
    const calls: URL[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: URL | string) => {
        const url = new URL(String(input))
        calls.push(url)
        if (!url.searchParams.get('pageToken')) {
          return jsonResponse({
            summary: 'me@example.com',
            nextPageToken: 'p2',
            items: [item('a')]
          })
        }
        return jsonResponse({ items: [item('b'), item('c')] })
      })
    )
    const result = await fetchPrimaryEvents(async () => 'tok', T0)
    expect(result.email).toBe('me@example.com')
    expect(result.items.map((i) => i.id)).toEqual(['a', 'b', 'c'])
    expect(calls).toHaveLength(2)
    expect(calls[1].searchParams.get('pageToken')).toBe('p2')
  })

  it('asks for events up to the last day that Kin shows', async () => {
    let seen: URL | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: URL | string) => {
        seen = new URL(String(input))
        return jsonResponse({ items: [] })
      })
    )
    await fetchPrimaryEvents(async () => 'tok', T0)
    expect(seen!.searchParams.get('timeMax')).toBe(new Date(kinCalendarEnd(T0)).toISOString())
  })

  it('stops after the page cap instead of looping forever', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ nextPageToken: 'more', items: [item('x')] }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await fetchPrimaryEvents(async () => 'tok', T0)
    expect(fetchMock).toHaveBeenCalledTimes(10)
    expect(result.items).toHaveLength(10)
  })
})

describe('alert window stays near-term', () => {
  it('an event three days out never yields an alert', () => {
    const later = kinMeeting(T0 + 3 * 24 * 60 * MIN)
    expect(dueMeetingAlerts([later], new Set(), T0)).toEqual([])
  })
})
