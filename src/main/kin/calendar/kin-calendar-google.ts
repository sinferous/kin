// Kin calendar: one read of the primary Google Calendar (a two-day window around now).
import type { GoogleEventLite } from './kin-calendar-schedule'

const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const LOOK_BACK_MS = 12 * 60 * 60 * 1000
const LOOK_AHEAD_MS = 48 * 60 * 60 * 1000
const HTTP_TIMEOUT_MS = 20_000
// Only the fields Kin shows; the answer stays a few kilobytes.
const FIELDS =
  'summary,items(id,status,summary,location,hangoutLink,start,end,attendees(self,responseStatus),conferenceData/entryPoints(entryPointType,uri))'

type EventsAnswer = {
  summary?: string
  items?: GoogleEventLite[]
  error?: { message?: string }
}

/**
 * Events from 12 hours ago to 48 hours ahead. `token(true)` must return a renewed token: a 401
 * is retried once with it. Returns the account address when Google gives it.
 */
export async function fetchPrimaryEvents(
  token: (renew: boolean) => Promise<string>,
  now: number
): Promise<{ email: string | null; items: GoogleEventLite[] }> {
  const url = new URL(EVENTS_URL)
  url.searchParams.set('timeMin', new Date(now - LOOK_BACK_MS).toISOString())
  url.searchParams.set('timeMax', new Date(now + LOOK_AHEAD_MS).toISOString())
  url.searchParams.set('singleEvents', 'true')
  url.searchParams.set('orderBy', 'startTime')
  url.searchParams.set('maxResults', '250')
  url.searchParams.set('fields', FIELDS)
  for (const renew of [false, true]) {
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${await token(renew)}` },
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS)
    })
    if (response.status === 401 && !renew) {
      continue
    }
    const body = (await response.json().catch(() => ({}))) as EventsAnswer
    if (!response.ok) {
      const message = body.error?.message ?? ''
      if (response.status === 403 && /has not been used|is disabled/i.test(message)) {
        throw new Error(
          'The Google Calendar API is off for this app. Turn it on in Google Cloud Console.'
        )
      }
      throw new Error(message || `Google Calendar answered ${response.status}.`)
    }
    // For the primary calendar, its name is the account's address.
    const email = body.summary?.includes('@') ? body.summary : null
    return { email, items: Array.isArray(body.items) ? body.items : [] }
  }
  throw new Error('Google refused the access token.')
}
