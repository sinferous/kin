// Kin: the one Google sign-in. The calendar and the tasks ask here for an access token, and hear
// when the sign-in changes.
import { app } from 'electron'
import type { KinGoogleSession } from '../../../shared/kin/kin-google-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { setKinGoogleStandIn } from './kin-google-api'
import { pickGoogleAppFile } from './kin-google-app-file'
import {
  kinGoogleAccess,
  KinSignInEnded,
  refreshGoogleAccess,
  revokeGoogleSignIn,
  signInToGoogle,
  type KinAccessToken
} from './kin-google-auth'
import {
  canEncrypt,
  deleteGoogleSecrets,
  loadGoogleSecrets,
  saveGoogleSecrets,
  type KinGoogleSecrets
} from './kin-google-store'

/** 'in': a new sign-in, maybe of another person. 'out': the sign-in is gone. */
export type KinGoogleEvent = 'in' | 'out' | 'changed'
export type KinGoogleAction = 'connect' | 'choose-app' | 'cancel' | 'disconnect'

let secrets: KinGoogleSecrets | null = null
let access: KinAccessToken | null = null
let renewing: Promise<string> | null = null
let connectError: string | null = null
let endedReason: string | null = null
let signIn: AbortController | null = null
const listeners = new Set<(event: KinGoogleEvent) => void>()

function tell(event: KinGoogleEvent): void {
  for (const listener of listeners) {
    listener(event)
  }
}

export function onKinGoogle(listener: (event: KinGoogleEvent) => void): void {
  listeners.add(listener)
}

function keep(next: KinGoogleSecrets): void {
  secrets = next
  saveGoogleSecrets(next)
}

export function kinGoogleSession(): KinGoogleSession {
  if (!canEncrypt()) {
    return { status: 'unsupported' }
  }
  if (secrets?.refreshToken && !endedReason) {
    return {
      status: 'connected',
      email: secrets.email,
      access: kinGoogleAccess(secrets.scope),
      signingIn: signIn !== null,
      signInError: connectError
    }
  }
  if (signIn) {
    return { status: 'signing-in' }
  }
  if (secrets && endedReason) {
    return { status: 'reconnect', email: secrets.email, reason: endedReason }
  }
  return { status: 'disconnected', hasApp: secrets !== null, error: connectError }
}

async function renewToken(used: KinGoogleSecrets, refreshToken: string): Promise<string> {
  // Another sign-in, or none, can come while Google answers. The answer is then not about it.
  const same = (): boolean => secrets?.refreshToken === refreshToken
  try {
    const next = await refreshGoogleAccess(used.app, refreshToken, used.scope)
    if (secrets && same()) {
      access = next
      if (next.scope !== secrets.scope) {
        keep({ ...secrets, scope: next.scope })
        tell('changed')
      }
    }
    return next.token
  } catch (error) {
    if (error instanceof KinSignInEnded && same()) {
      endedReason = error.message
      access = null
      tell('changed')
    }
    throw error
  }
}

/** An access token for one request. Fails when there is no sign-in, or when Google ended it. */
export async function kinGoogleToken(renew: boolean): Promise<string> {
  if (!secrets?.refreshToken || endedReason) {
    throw new Error('Kin is not connected to Google.')
  }
  if (!renew && access && access.expiresAt > Date.now()) {
    return access.token
  }
  // The calendar and the tasks can ask at the same time.
  renewing ??= renewToken(secrets, secrets.refreshToken).finally(() => {
    renewing = null
  })
  return renewing
}

/** The number of the user's Google project. A client id starts with it. */
export function kinGoogleProject(): string | null {
  return /^(\d+)-/.exec(secrets?.app.clientId ?? '')?.[1] ?? null
}

/** The calendar knows the address of the account. */
export function keepKinGoogleEmail(email: string | null): void {
  if (email && secrets && secrets.email !== email) {
    keep({ ...secrets, email })
  }
}

async function connect(): Promise<void> {
  if (!secrets || signIn) {
    return
  }
  const controller = new AbortController()
  signIn = controller
  connectError = null
  tell('changed')
  let event: KinGoogleEvent = 'changed'
  try {
    const result = await signInToGoogle(secrets.app, controller.signal)
    if (secrets && !controller.signal.aborted) {
      event = 'in'
      access = result.access
      endedReason = null
      keep({ ...secrets, refreshToken: result.refreshToken, scope: result.access.scope })
      getTrustedUIRendererWindow()?.focus()
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      connectError = (error as Error).message
      endedReason &&= connectError
    }
  } finally {
    if (signIn === controller) {
      signIn = null
    }
    tell(event)
  }
}

async function chooseApp(): Promise<void> {
  const picked = await pickGoogleAppFile()
  if (!picked || !picked.ok) {
    connectError = picked?.message ?? connectError
    tell('changed')
    return
  }
  const same = secrets?.app.clientId === picked.app.clientId ? secrets : null
  access = null
  endedReason = null
  connectError = null
  keep({
    version: 1,
    app: picked.app,
    refreshToken: same?.refreshToken ?? null,
    email: same?.email ?? null,
    scope: same?.scope ?? ''
  })
  tell(same ? 'changed' : 'out')
  void connect()
}

async function disconnect(): Promise<void> {
  signIn?.abort()
  const refreshToken = secrets?.refreshToken
  secrets = null
  access = null
  endedReason = null
  connectError = null
  deleteGoogleSecrets()
  tell('out')
  if (refreshToken) {
    await revokeGoogleSignIn(refreshToken)
  }
}

export async function runKinGoogleAction(action: KinGoogleAction): Promise<void> {
  if (!canEncrypt()) {
    return
  }
  try {
    if (action === 'choose-app') {
      await chooseApp()
    } else if (action === 'disconnect') {
      await disconnect()
    } else if (action === 'cancel') {
      signIn?.abort()
      connectError = null
      tell('changed')
    } else {
      // The user can take minutes in the browser.
      void connect()
    }
  } catch (error) {
    connectError = (error as Error).message
    tell('changed')
  }
}

/** Call once when the app is ready, before the calendar and the tasks start. */
export function startKinGoogleSession(): void {
  // Not in an installed Kin: no setting of this PC can send the sign-in to another server.
  setKinGoogleStandIn(app.isPackaged ? undefined : process.env.KIN_GOOGLE_STAND_IN)
  secrets = loadGoogleSecrets()
  app.once('will-quit', () => signIn?.abort())
}
