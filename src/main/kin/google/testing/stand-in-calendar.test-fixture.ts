// Kin: the calendar of the stand-in for Google. Rules from Google's documents of the Calendar API:
// events, events.list, events.patch, events.delete, "version resources" and "handle errors".
import { refuse, type StandInAnswer, type StandInCall } from './kin-google-stand-in.test-fixture'

type StandInTime = { dateTime?: string; date?: string; timeZone?: string }
export type StandInEvent = {
  id: string
  etag: string
  status: string
  summary?: string
  location?: string
  start: StandInTime
  end: StandInTime
  attendees?: { email: string; self?: boolean; responseStatus?: string }[]
  organizer?: { email: string; self?: boolean }
  [field: string]: unknown
}
export type StandInMail = { event: string; to: string }

type Account = {
  email: string
  events: Map<string, StandInEvent>
  mails: StandInMail[]
  next: (name: string) => string
  etag: () => string
}

// Google refuses a field that it does not know, so a typing error in Kin must not pass here.
const EVENT_FIELDS =
  'etag id status htmlLink created updated summary description location organizer creator start end recurringEventId originalStartTime attendees attendeesOmitted hangoutLink conferenceData guestsCanModify locked eventType'.split(
    ' '
  )

type Tree = { [name: string]: Tree | null }

/** Google's partial answers: "summary,items(id,start/dateTime)". */
export function readFields(fields: string): Tree {
  const tokens = fields.match(/[^,()/]+|[,()/]/g) ?? []
  let at = 0
  const inside = (): Tree | null => {
    if (tokens[at] === '/') {
      at += 2
      return { [tokens[at - 1]]: inside() }
    }
    if (tokens[at] === '(') {
      at += 1
      return list()
    }
    return null
  }
  const list = (): Tree => {
    const tree: Tree = {}
    while (at < tokens.length && tokens[at] !== ')') {
      at += 1
      if (tokens[at - 1] !== ',') {
        tree[tokens[at - 1]] = inside()
      }
    }
    at += 1
    return tree
  }
  return list()
}

export function pick(from: unknown, tree: Tree | null): unknown {
  if (!tree || typeof from !== 'object' || from === null) {
    return from
  }
  if (Array.isArray(from)) {
    return from.map((each) => pick(each, tree))
  }
  return Object.fromEntries(
    Object.entries(from)
      .filter(([name]) => name in tree)
      .map(([name, value]) => [name, pick(value, tree[name])])
  )
}

/** Patch semantics: parts are merged, `null` takes a field away, a list replaces the old list. */
export function merge(old: object, change: object): object {
  const next: Record<string, unknown> = { ...old }
  for (const [name, value] of Object.entries(change)) {
    if (value === null) {
      delete next[name]
    } else if (typeof value === 'object' && !Array.isArray(value)) {
      next[name] = merge((next[name] as object | undefined) ?? {}, value)
    } else {
      next[name] = value
    }
  }
  return next
}

const at = (time: StandInTime): number =>
  Date.parse(time.dateTime ?? `${time.date ?? 'none'}T00:00:00`)

function timeFault({ start, end }: StandInEvent): StandInAnswer | null {
  for (const time of [start, end]) {
    if (time?.date && time.dateTime) {
      return refuse(400, 'invalid', 'Invalid value for start or end time.')
    }
    if (time?.dateTime && !/(Z|[+-]\d\d:\d\d)$/.test(time.dateTime) && !time.timeZone) {
      return refuse(400, 'required', 'Missing time zone definition.')
    }
  }
  if (!start || !end || Number.isNaN(at(start)) || Number.isNaN(at(end))) {
    return refuse(400, 'required', 'Missing end time.')
  }
  if (Boolean(start.date) !== Boolean(end.date)) {
    return refuse(
      400,
      'invalid',
      'Start and end times must either both be date or both be dateTime.'
    )
  }
  const empty = start.date ? at(end) <= at(start) : at(end) < at(start)
  return empty ? refuse(400, 'timeRangeEmpty', 'The specified time range is empty.') : null
}

export function answerCalendar(account: Account, call: StandInCall): StandInAnswer {
  const [, , , id] = call.path.split('/')
  if (!call.path.startsWith('calendars/primary/events')) {
    return refuse(404, 'notFound', 'Not Found')
  }
  if (!id) {
    return call.method === 'POST' ? insert(account, call) : list(account, call)
  }
  const event = account.events.get(id)
  if (!event) {
    return refuse(404, 'notFound', 'Not Found')
  }
  if (call.method === 'GET') {
    // Google still knows a deleted event: its status is "cancelled".
    return { status: 200, body: event }
  }
  if (event.status === 'cancelled') {
    return refuse(410, 'deleted', 'Resource has been deleted')
  }
  if (call.etag && call.etag !== event.etag) {
    return refuse(412, 'conditionNotMet', 'Precondition Failed')
  }
  if (call.method === 'DELETE') {
    account.events.set(id, { ...event, status: 'cancelled', etag: account.etag() })
    tellGuests(account, call, event)
    return { status: 204 }
  }
  const next = { ...merge(event, call.body), id, etag: account.etag() } as StandInEvent
  const fault = timeFault(next)
  if (fault) {
    return fault
  }
  account.events.set(id, next)
  tellGuests(account, call, next)
  return { status: 200, body: next }
}

/** Without a choice, Google sends an email to the guests who do not use Google Calendar. */
function tellGuests(account: Account, call: StandInCall, event: StandInEvent): void {
  const to = call.query.get('sendUpdates') ?? 'externalOnly'
  if (to !== 'none' && event.attendees?.some((guest) => !guest.self)) {
    account.mails.push({ event: event.id, to })
  }
}

function insert(account: Account, call: StandInCall): StandInAnswer {
  const id = String(call.body.id ?? account.next('google'))
  if (!/^[a-v0-9]{5,1024}$/.test(id)) {
    return refuse(400, 'invalid', 'Invalid resource id value.')
  }
  if (account.events.has(id)) {
    return refuse(409, 'duplicate', 'The requested identifier already exists.')
  }
  const made = {
    status: 'confirmed',
    organizer: { email: account.email, self: true },
    eventType: 'default',
    htmlLink: `https://www.google.com/calendar/event?eid=${id}`
  }
  const event = { ...merge(made, call.body), id, etag: account.etag() } as StandInEvent
  const fault = timeFault(event)
  if (fault) {
    return fault
  }
  account.events.set(id, event)
  tellGuests(account, call, event)
  return { status: 200, body: event }
}

function list(account: Account, call: StandInCall): StandInAnswer {
  const { query } = call
  const tree = readFields(query.get('fields') ?? '')
  const strange = Object.keys(tree.items ?? {}).find((name) => !EVENT_FIELDS.includes(name))
  if (strange) {
    return refuse(400, 'invalidParameter', `Invalid field selection ${strange}`)
  }
  if (query.get('orderBy') === 'startTime' && query.get('singleEvents') !== 'true') {
    return refuse(400, 'invalid', 'The requested ordering is not available for the query.')
  }
  const from = Date.parse(query.get('timeMin') ?? '')
  const to = Date.parse(query.get('timeMax') ?? '')
  const items = [...account.events.values()]
    .filter((event) => event.status !== 'cancelled' && at(event.end) > from && at(event.start) < to)
    .sort((a, b) => at(a.start) - at(b.start))
  const size = Number(query.get('maxResults') ?? 250)
  const first = Number(query.get('pageToken') ?? 0)
  const more = first + size < items.length ? { nextPageToken: String(first + size) } : {}
  const page = { summary: account.email, items: items.slice(first, first + size), ...more }
  return { status: 200, body: pick(page, query.has('fields') ? tree : null) as object }
}
