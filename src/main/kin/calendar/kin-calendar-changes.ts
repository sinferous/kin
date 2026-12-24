// Kin calendar: adds, changes or deletes one event in the primary Google Calendar. Kin never
// overwrites a change that somebody else made at the same time, and it never emails the guests
// without a yes from the user.
import { z } from 'zod'
import type {
  KinEventChange,
  KinEventInput,
  KinEventResult
} from '../../../shared/kin/kin-calendar-types'
import { kinDateText } from '../../../shared/kin/kin-time'
import {
  callKinGoogle,
  KinGoogleError,
  kinGoogleUrl,
  type KinGoogleReason,
  type KinGoogleToken
} from '../google/kin-google-api'
import { KIN_EVENT_FIELDS } from './kin-calendar-google'
import { eventTimes, eventVersion, type GoogleEventLite } from './kin-calendar-schedule'

const MAX_TRIES = 3

const Input = z
  .object({
    title: z.string().trim().max(1024),
    startMs: z.number().int(),
    endMs: z.number().int(),
    allDay: z.boolean(),
    location: z.string().trim().max(1024)
  })
  .refine(({ startMs, endMs, allDay }) => (allDay ? endMs > startMs : endMs >= startMs))
const Id = z.string().min(5).max(1024)

const Change: z.ZodType<KinEventChange> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add'), id: Id, input: Input }),
  z.object({
    type: z.literal('change'),
    id: Id,
    version: z.string(),
    input: Input,
    emailGuests: z.boolean()
  }),
  z.object({ type: z.literal('delete'), id: Id, version: z.string(), emailGuests: z.boolean() })
])

type GoogleEvent = GoogleEventLite & { etag?: string }

const isReason = (error: unknown, reason: KinGoogleReason): boolean =>
  error instanceof KinGoogleError && error.reason === reason

function eventUrl(id: string | null, emailGuests: boolean): URL {
  const url = kinGoogleUrl('calendar', 'calendars', 'primary', 'events', ...(id ? [id] : []))
  // Always say it: without a choice, Google sends an email to some of the guests.
  url.searchParams.set('sendUpdates', emailGuests ? 'all' : 'none')
  return url
}

async function readEvent(token: KinGoogleToken, id: string): Promise<GoogleEvent> {
  const url = kinGoogleUrl('calendar', 'calendars', 'primary', 'events', id)
  url.searchParams.set('fields', `etag,${KIN_EVENT_FIELDS}`)
  const event = await callKinGoogle<GoogleEvent>('calendar', token, url)
  if (event.status === 'cancelled') {
    throw new KinGoogleError('gone', 'It is no longer in Google.')
  }
  return event
}

function googleTime(at: number, allDay: boolean): { date: string } | { dateTime: string } {
  return allDay ? { date: kinDateText(at) } : { dateTime: new Date(at).toISOString() }
}
const zone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Only what is different, so all that Kin does not show stays as it is. Null: nothing is. */
function differences(event: GoogleEvent, input: KinEventInput): object | null {
  const patch: Record<string, unknown> = {}
  if (input.title !== (event.summary?.trim() ?? '')) {
    patch.summary = input.title
  }
  if (input.location !== (event.location?.trim() ?? '')) {
    patch.location = input.location || null
  }
  const { startMs, endMs } = eventTimes(event)
  const wasAllDay = !event.start?.dateTime
  if (startMs !== input.startMs || endMs !== input.endMs || wasAllDay !== input.allDay) {
    // Google keeps a field that the change does not name, and refuses a day next to a time.
    const other =
      wasAllDay === input.allDay
        ? {}
        : input.allDay
          ? { dateTime: null, timeZone: null }
          : { date: null, timeZone: zone() }
    patch.start = { ...googleTime(input.startMs, input.allDay), ...other }
    patch.end = { ...googleTime(input.endMs, input.allDay), ...other }
  }
  return Object.keys(patch).length > 0 ? patch : null
}

/**
 * Sends a change only while Google has the event that the user saw. `body` gives what to send, or
 * null when Google has it already.
 */
async function changeSeen(
  token: KinGoogleToken,
  { id, version, emailGuests }: { id: string; version: string; emailGuests: boolean },
  method: 'PATCH' | 'DELETE',
  body: (event: GoogleEvent) => object | null | undefined
): Promise<void> {
  let refused: string | undefined
  for (let tries = 0; tries < MAX_TRIES; tries += 1) {
    const event = await readEvent(token, id)
    const change = body(event)
    if (change === null) {
      return
    }
    if (eventVersion(event) !== version) {
      break
    }
    // Google does not say if its version check works for one day of a repeated event. When it
    // refuses the version that it just gave, send the change without the check.
    const etag = event.etag === refused ? undefined : event.etag
    try {
      await callKinGoogle('calendar', token, eventUrl(id, emailGuests), {
        method,
        body: change,
        etag
      })
      return
    } catch (error) {
      if (!etag || !isReason(error, 'changed')) {
        throw error
      }
      refused = etag
    }
  }
  throw new KinGoogleError('changed', 'It changed in Google at the same time.')
}

async function addEvent(token: KinGoogleToken, id: string, input: KinEventInput): Promise<void> {
  const time = (at: number): object => ({
    ...googleTime(at, input.allDay),
    ...(input.allDay ? {} : { timeZone: zone() })
  })
  const body = {
    id,
    summary: input.title,
    ...(input.location ? { location: input.location } : {}),
    start: time(input.startMs),
    end: time(input.endMs)
  }
  try {
    await callKinGoogle('calendar', token, eventUrl(null, false), { method: 'POST', body })
  } catch (error) {
    if (!isReason(error, 'exists')) {
      throw error
    }
    // The first try did work, but its answer did not arrive. The user can have changed the form.
    const version = eventVersion(await readEvent(token, id))
    await changeEvent(token, { id, version, input, emailGuests: false })
  }
}

function changeEvent(
  token: KinGoogleToken,
  change: { id: string; version: string; input: KinEventInput; emailGuests: boolean }
): Promise<void> {
  return changeSeen(token, change, 'PATCH', (event) => differences(event, change.input))
}

/** One event only: a day of a repeated event has its own id, so the other days stay. */
async function apply(token: KinGoogleToken, change: KinEventChange): Promise<void> {
  if (change.type === 'add') {
    return addEvent(token, change.id, change.input)
  }
  if (change.type === 'change') {
    return changeEvent(token, change)
  }
  try {
    await changeSeen(token, change, 'DELETE', () => undefined)
  } catch (error) {
    // Somebody deleted it already, so the user has what they want.
    if (!isReason(error, 'gone')) {
      throw error
    }
  }
}

export async function runKinEventChange(
  token: KinGoogleToken,
  asked: unknown
): Promise<KinEventResult> {
  const change = Change.safeParse(asked)
  if (!change.success) {
    return { ok: false, reason: 'error', message: 'This event is not complete.' }
  }
  try {
    await apply(token, change.data)
    return { ok: true }
  } catch (error) {
    const reason = (['changed', 'gone'] as const).find((each) => isReason(error, each)) ?? 'error'
    return { ok: false, reason, message: (error as Error).message }
  }
}
