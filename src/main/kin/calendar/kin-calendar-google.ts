// Kin calendar: reads the primary Google Calendar for the rest of this month (plus the last 12 h,
// so a meeting that is still running stays on the list).
import type { GoogleEventLite } from './kin-calendar-schedule'

const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const LOOK_BACK_MS = 12 * 60 * 60 * 1000
const HTTP_TIMEOUT_MS = 20_000
const PAGE_SIZE = 250
// A month of events fits in a few pages; the cap keeps a broken token from looping forever.
const MAX_PAGES = 10
// Only the fields Kin shows; the answer stays small.
const FIELDS =
  'summary,nextPageToken,items(id,status,summary,location,hangoutLink,start,end,attendees(self,responseStatus),conferenceData/entryPoints(entryPointType,uri))'

type EventsAnswer = {
  summary?: string
  nextPageToken?: string
  items?: GoogleEventLite[]
  error?: { message?: string }
}

/** The end of the current month, local time. */
export function endOfMonth(now: number): number {
  const date = new Date(now)
  return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
}

/**
 * Events from 12 hours ago to the end of this month, all pages. `token(true)` must return a renewed
 * token: a 401 is retried once with it. Returns the account address when Google gives it.
 */
export async function fetchPrimaryEvents(
  token: (renew: boolean) => Promise<string>,
  now: number
): Promise<{ email: string | null; items: GoogleEventLite[] }> {
  const items: GoogleEventLite[] = []
  let email: string | null = null
  let pageToken: string | undefined
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const answer = await fetchPage(token, now, pageToken)
    if (page === 0) {
      // For the primary calendar, its name is the account's address.
      email = answer.summary?.includes('@') ? answer.summary : null
    }
    items.push(...(Array.isArray(answer.items) ? answer.items : []))
    pageToken = answer.nextPageToken
    if (!pageToken) {
      return { email, items }
    }
  }
  return { email, items }
}

async function fetchPage(
  token: (renew: boolean) => Promise<string>,
  now: number,
  pageToken: string | undefined
): Promise<EventsAnswer> {
  const url = new URL(EVENTS_URL)
  url.searchParams.set('timeMin', new Date(now - LOOK_BACK_MS).toISOString())
  url.searchParams.set('timeMax', new Date(endOfMonth(now)).toISOString())
  url.searchParams.set('singleEvents', 'true')
  url.searchParams.set('orderBy', 'startTime')
  url.searchParams.set('maxResults', String(PAGE_SIZE))
  url.searchParams.set('fields', FIELDS)
  if (pageToken) {
    url.searchParams.set('pageToken', pageToken)
  }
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
    return body
  }
  throw new Error('Google refused the access token.')
}
