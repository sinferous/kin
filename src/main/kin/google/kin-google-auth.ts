// Kin: Google sign-in for a desktop app (loopback redirect + PKCE), and token refresh.
// The person brings their own Google app file.
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { shell } from 'electron'
import type { KinGoogleAccess } from '../../../shared/kin/kin-google-types'
import { kinGoogleUrl, postKinGoogleForm } from './kin-google-api'

/** Read and change events. A sign-in from before Kin could change them has only `.readonly`. */
export const KIN_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
export const KIN_TASKS_SCOPE = 'https://www.googleapis.com/auth/tasks'
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000

export type KinGoogleApp = { clientId: string; clientSecret: string }
/** `scope`: what the user allowed, as Google lists it. */
export type KinAccessToken = { token: string; expiresAt: number; scope: string }

/** Google refused the saved sign-in (revoked, expired, or the app was deleted). */
export class KinSignInEnded extends Error {}

const ASKED = `${KIN_EVENTS_SCOPE} ${KIN_TASKS_SCOPE}`

const base64url = (bytes: Buffer): string => bytes.toString('base64url')

const DONE_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kin</title></head>
<body style="font:16px system-ui;margin:20vh auto;max-width:420px;text-align:center;color:#14181F">
<p><b>Kin is connected to Google.</b></p><p>You can close this tab.</p></body></html>`
const FAILED_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kin</title></head>
<body style="font:16px system-ui;margin:20vh auto;max-width:420px;text-align:center;color:#14181F">
<p><b>Kin did not get access.</b></p><p>Close this tab and try again in Kin.</p></body></html>`

export function kinGoogleAccess(scope: string): KinGoogleAccess {
  const allowed = scope.split(' ')
  return { events: allowed.includes(KIN_EVENTS_SCOPE), tasks: allowed.includes(KIN_TASKS_SCOPE) }
}

type TokenAnswer = {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
  error?: string
  error_description?: string
}

function tokenOf(answer: TokenAnswer, scope: string): KinAccessToken {
  if (!answer.access_token) {
    throw new Error('Google sent no access token.')
  }
  return {
    token: answer.access_token,
    // A minute early, so a call never starts with a token about to end.
    expiresAt: Date.now() + Math.max(60, (answer.expires_in ?? 3600) - 60) * 1000,
    scope: answer.scope ?? scope
  }
}

/**
 * Opens Google's sign-in in the default browser and waits for the answer on a one-time local
 * port. Resolves with the long-lived sign-in (refresh token) and a first access token.
 */
export async function signInToGoogle(
  app: KinGoogleApp,
  signal: AbortSignal
): Promise<{ refreshToken: string; access: KinAccessToken }> {
  const verifier = base64url(randomBytes(32))
  const challenge = base64url(createHash('sha256').update(verifier).digest())
  const state = base64url(randomBytes(16))

  let server: Server | null = null
  const closeServer = (): void => {
    server?.close()
    server = null
  }
  try {
    const { code, redirectUri } = await new Promise<{ code: string; redirectUri: string }>(
      (resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Sign-in took too long. Try again.')),
          SIGN_IN_TIMEOUT_MS
        )
        const fail = (error: Error): void => {
          clearTimeout(timeout)
          reject(error)
        }
        signal.addEventListener('abort', () => fail(new Error('Sign-in cancelled.')), {
          once: true
        })
        let redirectUri = ''
        server = createServer((request, response) => {
          const url = new URL(request.url ?? '/', redirectUri)
          // Browsers also ask for /favicon.ico; only the redirect with our state counts.
          if (url.pathname !== '/' || url.searchParams.get('state') !== state) {
            response.writeHead(404).end()
            return
          }
          const code = url.searchParams.get('code')
          response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          response.end(code ? DONE_PAGE : FAILED_PAGE)
          clearTimeout(timeout)
          if (code) {
            resolve({ code, redirectUri })
          } else {
            const reason = url.searchParams.get('error')
            reject(
              new Error(
                reason === 'access_denied'
                  ? 'Access was not allowed in the browser.'
                  : `Google refused the sign-in (${reason ?? 'no reason'}).`
              )
            )
          }
        })
        server.on('error', (error) => fail(error))
        server.listen(0, '127.0.0.1', () => {
          const address = server?.address()
          if (!address || typeof address === 'string') {
            fail(new Error('Kin could not open a local port for the sign-in.'))
            return
          }
          redirectUri = `http://127.0.0.1:${address.port}`
          const auth = kinGoogleUrl('auth')
          auth.searchParams.set('client_id', app.clientId)
          auth.searchParams.set('redirect_uri', redirectUri)
          auth.searchParams.set('response_type', 'code')
          // Google gives a desktop app no way to ask for more later, so ask for both at once.
          auth.searchParams.set('scope', ASKED)
          auth.searchParams.set('code_challenge', challenge)
          auth.searchParams.set('code_challenge_method', 'S256')
          auth.searchParams.set('state', state)
          auth.searchParams.set('access_type', 'offline')
          // Always ask, so Google sends a refresh token even on a second connect.
          auth.searchParams.set('prompt', 'consent')
          void shell.openExternal(auth.toString()).catch(fail)
        })
      }
    )
    closeServer()
    const response = await postKinGoogleForm('token', {
      client_id: app.clientId,
      client_secret: app.clientSecret,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    })
    const answer = (await response.json().catch(() => ({}))) as TokenAnswer
    if (!response.ok) {
      throw new Error(
        `Google did not finish the sign-in: ${answer.error_description ?? answer.error ?? response.status}`
      )
    }
    if (!answer.refresh_token) {
      throw new Error(
        'Google sent no lasting sign-in. Remove Kin at myaccount.google.com, then connect again.'
      )
    }
    const access = tokenOf(answer, ASKED)
    // In the browser each access has its own tick. Kin works without the tasks.
    if (!kinGoogleAccess(access.scope).events) {
      throw new Error('Calendar access was not ticked in the browser. Connect again and allow it.')
    }
    return { refreshToken: answer.refresh_token, access }
  } finally {
    closeServer()
  }
}

/**
 * A fresh access token from the saved sign-in, which had `scope`. Throws KinSignInEnded when Google
 * ended it.
 */
export async function refreshGoogleAccess(
  app: KinGoogleApp,
  refreshToken: string,
  scope: string
): Promise<KinAccessToken> {
  const response = await postKinGoogleForm('token', {
    client_id: app.clientId,
    client_secret: app.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  })
  const answer = (await response.json().catch(() => ({}))) as TokenAnswer
  if (!response.ok) {
    if (
      answer.error === 'invalid_grant' ||
      answer.error === 'invalid_client' ||
      answer.error === 'unauthorized_client'
    ) {
      throw new KinSignInEnded(
        answer.error === 'invalid_grant'
          ? 'Google ended the sign-in. Connect again.'
          : 'Google no longer knows this app. Choose the app file again.'
      )
    }
    throw new Error(`Google refused a token refresh (${answer.error ?? response.status}).`)
  }
  return tokenOf(answer, scope)
}

/** Best effort: tells Google to forget the sign-in. */
export async function revokeGoogleSignIn(refreshToken: string): Promise<void> {
  try {
    await postKinGoogleForm('revoke', { token: refreshToken })
  } catch {
    // Offline: the local copy is deleted anyway.
  }
}
