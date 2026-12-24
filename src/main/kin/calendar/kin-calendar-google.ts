// Kin calendar: reads the primary Google Calendar for the rest of this month (plus the last 12 h,
// so a meeting that is still running stays on the list).
import { callKinGoogle, kinGoogleUrl, type KinGoogleToken } from '../google/kin-google-api'
import type { GoogleEventLite } from './kin-calendar-schedule'

const LOOK_BACK_MS = 12 * 60 * 60 * 1000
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
}

/** The end of the current month, local time. */
export function endOfMonth(now: number): number {
  const date = new Date(now)
  return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
}

/**
 * Events from 12 hours ago to the end of this month, all pages. Returns the account address when
 * Google gives it.
 */
export async function fetchPrimaryEvents(
  token: KinGoogleToken,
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

function fetchPage(
  token: KinGoogleToken,
  now: number,
  pageToken: string | undefined
): Promise<EventsAnswer> {
  const url = kinGoogleUrl('calendar', 'calendars', 'primary', 'events')
  url.searchParams.set('timeMin', new Date(now - LOOK_BACK_MS).toISOString())
  url.searchParams.set('timeMax', new Date(endOfMonth(now)).toISOString())
  url.searchParams.set('singleEvents', 'true')
  url.searchParams.set('orderBy', 'startTime')
  url.searchParams.set('maxResults', String(PAGE_SIZE))
  url.searchParams.set('fields', FIELDS)
  if (pageToken) {
    url.searchParams.set('pageToken', pageToken)
  }
  return callKinGoogle<EventsAnswer>('calendar', token, url)
}
