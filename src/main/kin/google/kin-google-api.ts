// Kin: each request to Google goes through here. Kin calls only Google's own addresses; a test puts
// a stand-in on this PC in their place.
const HTTP_TIMEOUT_MS = 20_000

const GOOGLE = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  calendar: 'https://www.googleapis.com/calendar/v3/',
  tasks: 'https://tasks.googleapis.com/tasks/v1/'
}
type KinGooglePart = keyof typeof GOOGLE

let addresses = GOOGLE

/** For tests. Without an address on this PC, Kin calls Google. */
export function setKinGoogleStandIn(base: string | undefined): void {
  addresses =
    base && /^http:\/\/127\.0\.0\.1:\d+$/.test(base)
      ? {
          auth: `${base}/auth`,
          token: `${base}/token`,
          revoke: `${base}/revoke`,
          calendar: `${base}/calendar/v3/`,
          tasks: `${base}/tasks/v1/`
        }
      : GOOGLE
}

/** `path` is made of ids that Google gave; each one is encoded, so it stays one part of the path. */
export function kinGoogleUrl(part: KinGooglePart, ...path: string[]): URL {
  // Google writes "users/@me" with the plain sign.
  const encoded = path.map((each) => encodeURIComponent(each).replaceAll('%40', '@'))
  return new URL(addresses[part] + encoded.join('/'))
}

/** Gives an access token; `renew` asks for a fresh one. */
export type KinGoogleToken = (renew: boolean) => Promise<string>

export type KinGoogleReason =
  /** Somebody changed it since Kin read it. */
  | 'changed'
  | 'gone'
  /** An id that is already in use. */
  | 'exists'
  /** The API is not turned on in the user's Google project. */
  | 'api-off'
  /** The user did not allow this in the sign-in. */
  | 'no-access'
  /** Google does not let this user do it. */
  | 'refused'
  | 'busy'
  | 'offline'
  | 'other'

/** A request that did not work, with a line that the user can read. */
export class KinGoogleError extends Error {
  reason: KinGoogleReason

  constructor(reason: KinGoogleReason, message: string) {
    super(message)
    this.reason = reason
  }
}

type GoogleFault = { message?: string; errors?: { reason?: string }[] }

function faultOf(part: KinGooglePart, status: number, fault: GoogleFault): KinGoogleError {
  const message = fault.message ?? ''
  const reasons = (fault.errors ?? []).map((each) => each.reason ?? '')
  const name = part === 'tasks' ? 'Google Tasks' : 'Google Calendar'
  if (status === 412) {
    return new KinGoogleError('changed', 'It changed in Google at the same time.')
  }
  if (status === 404 || status === 410) {
    return new KinGoogleError('gone', 'It is no longer in Google.')
  }
  if (status === 409) {
    return new KinGoogleError('exists', message || 'It is already in Google.')
  }
  if (status === 429 || (status === 403 && reasons.some((r) => /LimitExceeded|quota/i.test(r)))) {
    return new KinGoogleError('busy', `${name} gets too many requests. Try again in a minute.`)
  }
  if (status === 403 && /has not been used|is disabled/i.test(message)) {
    return new KinGoogleError(
      'api-off',
      `The ${name} API is off for this app. Turn it on in Google Cloud Console.`
    )
  }
  if (status === 403 && /insufficient authentication scopes/i.test(message)) {
    return new KinGoogleError('no-access', `The sign-in does not permit this in ${name}.`)
  }
  if (status === 403) {
    return new KinGoogleError('refused', message || `${name} does not permit this.`)
  }
  return new KinGoogleError('other', message || `${name} answered ${status}.`)
}

type KinGoogleRequest = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: object
  /** Only do it while Google still has this version. */
  etag?: string
}

async function send(url: URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) })
  } catch (error) {
    throw new KinGoogleError(
      'offline',
      (error as Error).name === 'TimeoutError'
        ? 'Google did not answer in time.'
        : 'No connection to Google.'
    )
  }
}

/** One request with the sign-in. A refused token is renewed once. The answer can be empty. */
export async function callKinGoogle<T extends object>(
  part: 'calendar' | 'tasks',
  token: KinGoogleToken,
  url: URL,
  { method = 'GET', body, etag }: KinGoogleRequest = {}
): Promise<Partial<T>> {
  for (const renew of [false, true]) {
    const response = await send(url, {
      method,
      headers: {
        authorization: `Bearer ${await token(renew)}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(etag ? { 'if-match': etag } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    })
    if (response.status === 401 && !renew) {
      continue
    }
    const answer = (await response.json().catch(() => ({}))) as { error?: GoogleFault } & Partial<T>
    if (response.status === 401) {
      break
    }
    if (!response.ok) {
      throw faultOf(part, response.status, answer.error ?? {})
    }
    return answer
  }
  throw new KinGoogleError('other', 'Google refused the access token.')
}

/** The sign-in's own requests: a form, without an access token. */
export function postKinGoogleForm(
  part: 'token' | 'revoke',
  form: Record<string, string>
): Promise<Response> {
  return send(kinGoogleUrl(part), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString()
  })
}
