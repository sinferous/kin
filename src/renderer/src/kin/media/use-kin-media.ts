// Kin: live system media state (what Windows reports as playing), shared by every player view.
import { useEffect, useState } from 'react'
import type { KinMediaCommand, KinMediaState } from '../../../../shared/kin/kin-media-types'

let current: KinMediaState = { kind: 'none' }
const listeners = new Set<(state: KinMediaState) => void>()
let stopUpdates: (() => void) | null = null

function connect(): void {
  if (stopUpdates) {
    return
  }
  const api = window.api?.kin?.media
  if (!api) {
    return
  }
  stopUpdates = api.onUpdate((state) => {
    current = state
    for (const listener of listeners) {
      listener(state)
    }
  })
  void api.subscribe().then((state) => {
    current = state
    for (const listener of listeners) {
      listener(state)
    }
  })
}

function disconnect(): void {
  stopUpdates?.()
  stopUpdates = null
  void window.api?.kin?.media.unsubscribe()
}

export function useKinMedia(): KinMediaState {
  const [state, setState] = useState<KinMediaState>(current)
  useEffect(() => {
    listeners.add(setState)
    connect()
    return () => {
      listeners.delete(setState)
      if (listeners.size === 0) {
        disconnect()
      }
    }
  }, [])
  return state
}

export function sendKinMediaCommand(command: KinMediaCommand): void {
  void window.api?.kin?.media.command(command)
}

/** "chrome.exe", "Chrome._crx_<id>.UserData.Profile1" (an installed web app) -> "Chrome". */
export function kinMediaAppLabel(app: string): string {
  const known: Record<string, string> = {
    chrome: 'Chrome',
    msedge: 'Edge',
    firefox: 'Firefox',
    brave: 'Brave',
    spotify: 'Spotify',
    vlc: 'VLC',
    zunemusic: 'Media Player',
    // Kin's own pages (Browser pane, player); electron is the dev build's name.
    kin: 'Kin',
    electron: 'Kin',
    // Kin's app id is the one it inherited from Orca: "com.stablyai.orca".
    stablyai: 'Kin'
  }
  const base = app.split('!').pop() ?? app
  const parts = base
    .replace(/\.exe$/i, '')
    .split(/[._]/)
    .filter(Boolean)
  for (const part of parts) {
    const label = known[part.toLowerCase()]
    if (label) {
      return label
    }
  }
  const first = parts[0] ?? base
  return first.charAt(0).toUpperCase() + first.slice(1)
}
