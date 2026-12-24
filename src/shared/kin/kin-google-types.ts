// Kin: the one Google sign-in for the calendar and the tasks, shared by main, preload and renderer.

/** What the user allowed in Google. To read the calendar is always part of it. */
export type KinGoogleAccess = {
  /** Add, change and delete events. */
  events: boolean
  /** Google Tasks. */
  tasks: boolean
}

export type KinGoogleSession =
  /** Windows can't encrypt the sign-in on this PC, so Kin won't keep one. */
  | { status: 'unsupported' }
  /** `hasApp`: a Google app file is saved, so only the sign-in is missing. */
  | { status: 'disconnected'; hasApp: boolean; error: string | null }
  | { status: 'signing-in' }
  | {
      status: 'connected'
      email: string | null
      access: KinGoogleAccess
      /** The user allows more in the browser now. The sign-in from before still works. */
      signingIn: boolean
      /** Why that did not work. */
      signInError: string | null
    }
  /** Google ended the sign-in (revoked, or the app was removed). */
  | { status: 'reconnect'; email: string | null; reason: string }
