// Kin: keeps a copy of something in Google up to date: every few minutes, after a sign-in, when the
// PC wakes, and after each change. The calendar has one and the tasks have one.
import { app, powerMonitor } from 'electron'
import type { KinGoogleAccess } from '../../../shared/kin/kin-google-types'
import { kinGoogleSession, onKinGoogle, type KinGoogleEvent } from './kin-google-session'

const POLL_MS = 5 * 60 * 1000
/** Lets the window appear first. */
const FIRST_MS = 3000

type Options<T> = {
  empty: T
  /** What the sign-in must permit. */
  allowed: (access: KinGoogleAccess) => boolean
  read: (now: number) => Promise<T>
  /** `fresh`: the data came from Google just now. */
  onUpdate: (fresh: boolean) => void
}

export class KinGoogleFeed<T> {
  data: T
  lastSyncAt: number | null = null
  /** Why the last read failed. The data is then the one from before. */
  error: Error | null = null
  private readonly options: Options<T>
  private reading: Promise<void> | null = null
  private changes = 0
  /** Counts what makes the answers on the way too old: a sign-in and a change. */
  private version = 0

  constructor(options: Options<T>) {
    this.options = options
    this.data = options.empty
  }

  /** The user is signed in and permits this. */
  get on(): boolean {
    const session = kinGoogleSession()
    return session.status === 'connected' && this.options.allowed(session.access)
  }

  /** Reads all again. During a change it does nothing, because a read follows the change. */
  async sync(): Promise<void> {
    if (!this.on || this.changes > 0) {
      return
    }
    this.reading ??= this.read()
    return this.reading
  }

  /** Does a change in Google, then starts to read again. */
  async change<R>(work: () => Promise<R>): Promise<R> {
    this.changes += 1
    this.drop()
    try {
      return await work()
    } finally {
      this.changes -= 1
      void this.sync()
    }
  }

  /** Shows a change before Google has it. Only for use in `change`. */
  edit(next: (data: T) => T): void {
    this.data = next(this.data)
    this.options.onUpdate(false)
  }

  /** Call once when the app is ready. */
  start(): void {
    onKinGoogle((event) => this.onGoogle(event))
    const sync = (): void => void this.sync()
    const poll = setInterval(sync, POLL_MS)
    setTimeout(sync, FIRST_MS)
    powerMonitor.on('resume', sync)
    powerMonitor.on('unlock-screen', sync)
    app.once('will-quit', () => clearInterval(poll))
  }

  private onGoogle(event: KinGoogleEvent): void {
    if (event !== 'changed') {
      this.drop()
      this.error = null
    }
    if (event === 'out') {
      this.data = this.options.empty
      this.lastSyncAt = null
    }
    this.options.onUpdate(false)
    if (event === 'in') {
      void this.sync()
    }
  }

  private drop(): void {
    this.version += 1
    this.reading = null
  }

  private async read(): Promise<void> {
    const { version } = this
    const now = Date.now()
    const answer = await this.options.read(now).then(
      (data) => ({ data, error: null }),
      (error: Error) => ({ data: null, error })
    )
    if (version !== this.version) {
      return
    }
    this.reading = null
    if (answer.data !== null) {
      this.data = answer.data
      this.lastSyncAt = now
      this.error = null
    } else if (this.on) {
      // When Google ended the sign-in, the session tells the user that.
      this.error = answer.error
    }
    this.options.onUpdate(answer.data !== null)
  }
}
