// Kin calendar: reads the primary Google Calendar up to the last day that Kin shows (plus the last
// 12 h, so a meeting that is still running stays on the list).
import { kinCalendarEnd } from '../../../shared/kin/kin-calendar-types'
import { callKinGoogle, kinGoogleUrl, type KinGoogleToken } from '../google/kin-google-api'
import type { GoogleEventLite } from './kin-calendar-schedule'

const LOOK_BACK_MS = 12 * 60 * 60 * 1000
const PAGE_SIZE = 250
// A month of events fits in a few pages; the cap keeps a broken token from looping forever.
const MAX_PAGES = 10
/** Only what Kin uses of an event; the answer stays small. */
export const KIN_EVENT_FIELDS =
  'id,status,summary,location,hangoutLink,htmlLink,start,end,attendees(self,responseStatus,resource),organizer(self),guestsCanModify,locked,eventType,recurringEventId,conferenceData/entryPoints(entryPointType,uri)'

type EventsAnswer = {
  summary?: string
  nextPageToken?: string
  items?: GoogleEventLite[]
}

/** All pages. Returns the account address when Google gives it. */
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
  url.searchParams.set('timeMax', new Date(kinCalendarEnd(now)).toISOString())
  url.searchParams.set('singleEvents', 'true')
  url.searchParams.set('orderBy', 'startTime')
  url.searchParams.set('maxResults', String(PAGE_SIZE))
  url.searchParams.set('fields', `summary,nextPageToken,items(${KIN_EVENT_FIELDS})`)
  if (pageToken) {
    url.searchParams.set('pageToken', pageToken)
  }
  return callKinGoogle<EventsAnswer>('calendar', token, url)
}
