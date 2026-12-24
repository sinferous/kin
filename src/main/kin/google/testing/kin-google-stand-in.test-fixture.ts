// Kin: a stand-in for Google on this PC, for tests. It keeps one made-up account in memory and
// answers as Google's documents say. It never calls Google.
import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import {
  answerCalendar,
  type StandInEvent,
  type StandInMail
} from './stand-in-calendar.test-fixture'
import { answerTasks, type StandInLists, type StandInTask } from './stand-in-tasks.test-fixture'

export type StandInCall = {
  method: string
  path: string
  query: URLSearchParams
  body: Record<string, unknown>
  /** The version that the caller wants to change. */
  etag: string | null
}
export type StandInAnswer = { status: number; body?: object }

export const refuse = (status: number, reason: string, message: string): StandInAnswer => ({
  status,
  body: { error: { code: status, message, errors: [{ domain: 'global', reason, message }] } }
})

const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
export const READ_ONLY = `${EVENTS}.readonly`
const TASKS = 'https://www.googleapis.com/auth/tasks'

async function textOf(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = []
  for await (const part of request) {
    parts.push(part as Buffer)
  }
  return Buffer.concat(parts).toString('utf8')
}

export class KinGoogleStandIn {
  url = ''
  email = 'me@example.com'
  events = new Map<string, StandInEvent>()
  lists: StandInLists = new Map()
  /** Emails that Google sends to the guests. */
  mails: StandInMail[] = []
  calls: StandInCall[] = []
  /** What the user ticks in the browser. Null: the user says no. Undefined: all of it. */
  allows: string | null | undefined
  /** Runs before each answer. An answer from here replaces the real one. */
  before: ((call: StandInCall) => StandInAnswer | void) | null = null
  private server: Server | null = null
  private count = 0
  private codes = new Map<string, { challenge: string; scope: string; back: string }>()
  private signIns = new Map<string, string>()
  private passes = new Map<string, string>()

  async start(): Promise<this> {
    this.server = createServer((request, response) => void this.serve(request, response))
    await new Promise<void>((resolve) => this.server?.listen(0, '127.0.0.1', resolve))
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
    return this
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections()
    await new Promise((resolve) => this.server?.close(resolve) ?? resolve(null))
  }

  next(name: string): string {
    this.count += 1
    return `${name}${this.count}`
  }

  /** The next version of an event. */
  etag(): string {
    return `"${this.next('v')}"`
  }

  /** A sign-in from before, with what it permits. */
  signIn(scope: string): string {
    const name = this.next('stand-in-refresh-')
    this.signIns.set(name, scope)
    return name
  }

  /** An access token, without the sign-in. */
  access(scope: string): string {
    const name = this.next('stand-in-pass-')
    this.passes.set(name, scope)
    return name
  }

  /** Puts an event of half an hour in the calendar, or a newer version of it. */
  put(id: string, startMs: number, more: Partial<StandInEvent> = {}): StandInEvent {
    const event = {
      id,
      etag: this.etag(),
      status: 'confirmed',
      summary: id,
      organizer: { email: this.email, self: true },
      eventType: 'default',
      htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
      start: { dateTime: new Date(startMs).toISOString(), timeZone: 'Asia/Kolkata' },
      end: { dateTime: new Date(startMs + 30 * 60_000).toISOString(), timeZone: 'Asia/Kolkata' },
      ...more
    }
    this.events.set(id, event)
    return event
  }

  /** Puts a task at the end of a list. The first one makes the list. */
  putTask(list: string, title: string, more: Partial<StandInTask> = {}): StandInTask {
    const id = this.next('task')
    const position = `1${String(this.count).padStart(8, '0')}`
    const task: StandInTask = { id, title, status: 'needsAction', position, ...more }
    this.lists.set(
      list,
      (this.lists.get(list) ?? new Map<string, StandInTask>()).set(task.id, task)
    )
    return task
  }

  /** Google ends each sign-in, as after a new password. */
  endSignIns(): void {
    this.signIns.clear()
    this.passes.clear()
  }

  /** The access tokens are over; the sign-ins still work. */
  endPasses(): void {
    this.passes.clear()
  }

  callsTo(method: string, path: RegExp): StandInCall[] {
    return this.calls.filter((call) => call.method === method && path.test(call.path))
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.url)
    const text = await textOf(request)
    const form = request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')
    const call: StandInCall = {
      method: request.method ?? 'GET',
      path: decodeURIComponent(url.pathname),
      query: url.searchParams,
      body: form
        ? Object.fromEntries(new URLSearchParams(text))
        : (JSON.parse(text || '{}') as Record<string, unknown>),
      etag: request.headers['if-match'] ?? null
    }
    this.calls.push(call)
    if (call.path === '/auth') {
      response.writeHead(302, { location: this.browser(url.searchParams) }).end()
      return
    }
    const pass = request.headers.authorization?.replace(/^Bearer /, '') ?? ''
    const { status, body } = this.before?.(call) || this.answer(call, this.passes.get(pass))
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(status === 204 ? undefined : JSON.stringify(body ?? {}))
  }

  private answer(call: StandInCall, scope: string | undefined): StandInAnswer {
    if (call.path === '/token') {
      return this.token(call.body as Record<string, string>)
    }
    if (call.path === '/revoke') {
      this.signIns.delete(String(call.body.token))
      return { status: 200 }
    }
    if (scope === undefined) {
      return refuse(401, 'authError', 'Invalid Credentials')
    }
    const allowed = scope.split(' ')
    if (call.path.startsWith('/calendar/v3/')) {
      const need = call.method === 'GET' ? [EVENTS, READ_ONLY] : [EVENTS]
      return need.some((each) => allowed.includes(each))
        ? answerCalendar(this, { ...call, path: call.path.slice('/calendar/v3/'.length) })
        : refuse(403, 'forbidden', 'Request had insufficient authentication scopes.')
    }
    if (call.path.startsWith('/tasks/v1/')) {
      return allowed.includes(TASKS)
        ? answerTasks(this.lists, { ...call, path: call.path.slice('/tasks/v1/'.length) }, (name) =>
            this.next(name)
          )
        : refuse(403, 'forbidden', 'Request had insufficient authentication scopes.')
    }
    return refuse(404, 'notFound', 'Not Found')
  }

  /** What Google's page in the browser does: it sends the user back to Kin with an answer. */
  private browser(query: URLSearchParams): string {
    const back = new URL(query.get('redirect_uri') ?? '')
    back.searchParams.set('state', query.get('state') ?? '')
    if (this.allows === null) {
      back.searchParams.set('error', 'access_denied')
      return back.toString()
    }
    const code = this.next('stand-in-code-')
    const scope = this.allows ?? query.get('scope') ?? ''
    this.codes.set(code, {
      challenge: query.get('code_challenge') ?? '',
      scope,
      back: query.get('redirect_uri') ?? ''
    })
    back.searchParams.set('code', code)
    back.searchParams.set('scope', scope)
    return back.toString()
  }

  private token(form: Record<string, string>): StandInAnswer {
    const good = (scope: string, more: object = {}): StandInAnswer => {
      const pass = this.access(scope)
      return { status: 200, body: { access_token: pass, expires_in: 3599, scope, ...more } }
    }
    if (form.grant_type === 'refresh_token') {
      const scope = this.signIns.get(form.refresh_token)
      return scope === undefined ? { status: 400, body: { error: 'invalid_grant' } } : good(scope)
    }
    const code = this.codes.get(form.code)
    this.codes.delete(form.code)
    const proof = createHash('sha256').update(form.code_verifier).digest('base64url')
    if (!code || proof !== code.challenge || form.redirect_uri !== code.back) {
      return { status: 400, body: { error: 'invalid_grant' } }
    }
    return good(code.scope, { refresh_token: this.signIn(code.scope) })
  }
}
