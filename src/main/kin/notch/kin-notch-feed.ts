// Kin notch feed: a small local event stream for Kin Notch (a separate app, J:\Work\kin-notch).
// 127.0.0.1 only, on a free port, with a random token made at each start. Port and token are in
// %LOCALAPPDATA%\Kin\notch-feed.json, which only this Windows user can read.
//   GET  /events  Server-sent events: `alert` (reminder or meeting), `agent` (status line) and
//                 `voice` (what Kin hears while the person talks to it).
//   POST /open    {"what": "reminders" | "meeting" | "app", "key"?: string}: shows that in Kin.
// Read-only otherwise: the notch can not change anything in Kin.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app } from 'electron'
import type { KinVoiceState } from '../../../shared/kin/kin-voice-types'

export type KinNotchOpen = { what: 'reminders' | 'meeting' | 'app'; key?: string }
export type KinNotchAlert = {
  kind: 'reminder' | 'meeting'
  title: string
  body: string
  key?: string
}

const MAX_BODY = 1024
/** The notch shows two lines and drops very long events. */
const MAX_VOICE_TEXT = 300
const clients = new Set<ServerResponse>()
let server: Server | null = null
let token = ''
/** The last `agent` line, sent to a notch as soon as it connects. */
let lastAgent: string | null = null

function feedFile(): string | null {
  // macOS: ~/Library/Application Support/Kin (the notch reads the same path there).
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'Kin', 'notch-feed.json')
  }
  const base = process.env.LOCALAPPDATA
  return base ? join(base, 'Kin', 'notch-feed.json') : null
}

function authorized(req: IncomingMessage): boolean {
  // A web page could reach 127.0.0.1; a browser always sends Origin on these requests.
  if (req.headers.origin) {
    return false
  }
  const given = Buffer.from(String(req.headers.authorization ?? ''))
  const want = Buffer.from(`Bearer ${token}`)
  return given.length === want.length && timingSafeEqual(given, want)
}

function handle(
  req: IncomingMessage,
  res: ServerResponse,
  onOpen: (open: KinNotchOpen) => void
): void {
  if (!authorized(req)) {
    res.writeHead(401).end()
    return
  }
  if (req.method === 'GET' && req.url === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
    res.write(': kin\n\n')
    if (lastAgent) {
      res.write(`event: agent\ndata: ${lastAgent}\n\n`)
    }
    clients.add(res)
    req.on('close', () => clients.delete(res))
    return
  }
  if (req.method === 'POST' && req.url === '/open') {
    let body = ''
    req.setEncoding('utf8')
    req.on('data', (chunk: string) => {
      body += chunk
      if (body.length > MAX_BODY) {
        req.destroy()
      }
    })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body) as Partial<KinNotchOpen>
        if (parsed.what === 'reminders' || parsed.what === 'meeting' || parsed.what === 'app') {
          onOpen({
            what: parsed.what,
            key: typeof parsed.key === 'string' ? parsed.key : undefined
          })
          res.writeHead(204).end()
          return
        }
      } catch {
        // fall through to 400
      }
      res.writeHead(400).end()
    })
    return
  }
  res.writeHead(404).end()
}

function send(event: string, data: string): boolean {
  for (const res of clients) {
    res.write(`event: ${event}\ndata: ${data}\n\n`)
  }
  return clients.size > 0
}

/** True while a notch listens. Kin then shows reminders and meetings there instead of toasts. */
export function kinNotchConnected(): boolean {
  return clients.size > 0
}

/** Shows an alert in the notch. False when no notch listens: show a Windows toast instead. */
export function sendKinNotchAlert(alert: KinNotchAlert): boolean {
  return send('alert', JSON.stringify(alert))
}

export function sendKinNotchAgent(agent: { state: string; text: string }): void {
  lastAgent = JSON.stringify(agent)
  send('agent', lastAgent)
}

/** Shows the voice state in the notch. False when no notch listens: show Kin's own pill instead. */
export function sendKinNotchVoice(state: KinVoiceState): boolean {
  return send('voice', JSON.stringify({ ...state, text: state.text.slice(-MAX_VOICE_TEXT) }))
}

export function startKinNotchFeed(onOpen: (open: KinNotchOpen) => void): void {
  const file = feedFile()
  if (server || !file) {
    return
  }
  token = randomBytes(32).toString('hex')
  server = createServer((req, res) => handle(req, res, onOpen))
  server.on('error', (error) => console.warn('[kin-notch] feed stopped:', error))
  server.listen(0, '127.0.0.1', () => {
    const address = server?.address()
    if (!address || typeof address === 'string') {
      return
    }
    try {
      mkdirSync(join(file, '..'), { recursive: true })
      // The file holds the token: owner-only on macOS (the Windows profile ACL covers Windows).
      writeFileSync(file, JSON.stringify({ port: address.port, token, pid: process.pid }), {
        mode: 0o600
      })
    } catch (error) {
      console.warn('[kin-notch] could not write the feed file:', error)
    }
  })
  app.once('will-quit', () => {
    for (const res of clients) {
      res.end()
    }
    clients.clear()
    server?.close()
    server = null
    // Another Kin (dev beside installed) may have written the file since: remove only our own.
    try {
      if (readFileSync(file, 'utf8').includes(token)) {
        rmSync(file)
      }
    } catch {
      // already gone
    }
  })
}
