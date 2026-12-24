// Kin player: one small built-in browser page that plays YouTube videos in the Today column's mini
// TV. It uses Orca's browser engine and default profile, so logins are shared with the Browser pane.
// Only the video shows (kin-player-fit); search results come from main as a list under the TV.
import { useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { ORCA_BROWSER_PAGE_GUEST_WEB_PREFERENCES_ATTRIBUTE } from '../../../../shared/browser/guest-lifecycle/browser-guest-web-preferences'
import type { KinVideoResult } from '../../../../shared/kin/kin-player-types'
import { resolveBrowserPagePartition } from '@/components/browser-pane/host-guest/browser-page-partition'
import { kinPlayerTarget, kinSearchPageUrl, kinWatchUrl } from './kin-player-url'
import { createKinVideoFit, isKinVideoPage } from './kin-player-fit'
import { kinPlayerHost, refreshKinPlayerHost } from './kin-player-host'

const PAGE_ID = 'kin-player'
const LAST_URL_KEY = 'kin.player.lastUrl'

export type KinPlayerState = {
  open: boolean
  /** The watch page playing in the TV. */
  video: string | null
  title: string
  playing: boolean
  muted: boolean
  loading: boolean
  error: string | null
  query: string
  searching: boolean
  results: KinVideoResult[] | null
  searchError: string | null
}

const CLOSED: KinPlayerState = {
  open: false,
  video: null,
  title: '',
  playing: false,
  muted: false,
  loading: false,
  error: null,
  query: '',
  searching: false,
  results: null,
  searchError: null
}

let state: KinPlayerState = CLOSED
const listeners = new Set<() => void>()

function set(patch: Partial<KinPlayerState>): void {
  state = { ...state, ...patch }
  for (const listener of listeners) {
    listener()
  }
}

export function useKinPlayer(): KinPlayerState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state
  )
}

let webview: Electron.WebviewTag | null = null
let attached = false

function partition(): string {
  const store = useAppStore.getState()
  return resolveBrowserPagePartition({
    sessionProfileId: null,
    sessionPartition: null,
    localProfiles: store.browserSessionProfilesByHostId[LOCAL_EXECUTION_HOST_ID],
    mirroredProfiles: store.browserSessionProfiles,
    activeOrcaProfileId: store.activeOrcaProfileId
  })
}

function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

function createWebview(): Electron.WebviewTag {
  const view = document.createElement('webview') as Electron.WebviewTag
  view.setAttribute('partition', partition())
  view.setAttribute('webpreferences', ORCA_BROWSER_PAGE_GUEST_WEB_PREFERENCES_ATTRIBUTE)
  Object.assign(view.style, { width: '100%', height: '100%', border: 'none', background: '#000' })
  const fit = createKinVideoFit(view)
  fit.hide()
  view.addEventListener('media-started-playing', () => set({ playing: true }))
  view.addEventListener('media-paused', () => set({ playing: false }))
  view.addEventListener('page-title-updated', (event) =>
    set({ title: event.title.replace(/ - YouTube$/, '') })
  )
  view.addEventListener('did-start-loading', () => set({ loading: true }))
  view.addEventListener('did-stop-loading', () => set({ loading: false }))
  view.addEventListener('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isInPlace) {
      fit.hide()
    }
  })
  view.addEventListener('dom-ready', () => {
    if (isKinVideoPage(view.getURL())) {
      fit.apply()
    }
  })
  view.addEventListener('did-navigate', (event) => navigated(view, event.url, fit.hide))
  view.addEventListener('did-navigate-in-page', (event) => {
    if (event.isMainFrame) {
      navigated(view, event.url, fit.hide)
    }
  })
  view.addEventListener('did-fail-load', (event) => {
    // -3 is an aborted load (a newer navigation took over).
    if (event.isMainFrame && event.errorCode !== -3) {
      set({ loading: false, error: `Could not open the video (${event.errorDescription}).` })
    }
  })
  view.addEventListener('render-process-gone', () => {
    view.remove()
    webview = null
    attached = false
    set({ playing: false, error: 'The player stopped. Pick the video again.' })
  })
  return view
}

/** The TV keeps to videos: a link to any other page goes back to the video. */
function navigated(view: Electron.WebviewTag, url: string, hide: () => void): void {
  if (!/^https?:/.test(url)) {
    return
  }
  if (isKinVideoPage(url)) {
    localStorage.setItem(LAST_URL_KEY, url)
    set({ video: url, error: null })
    return
  }
  if (state.video && view.canGoBack()) {
    view.goBack()
    return
  }
  hide()
  set({ error: 'Only videos play here.' })
}

async function play(url: string): Promise<void> {
  set({ open: true, video: url, title: '', error: null })
  if (webview && attached) {
    void webview.loadURL(url).catch(() => {})
    return
  }
  if (!webview) {
    webview = createWebview()
    kinPlayerHost().appendChild(webview)
  }
  set({ loading: true })
  try {
    // Orca's browser admits a page only with a main-made marker; main then opens `url` in it
    // with the Browser pane's guest rules (popups, downloads, permissions).
    const marker = await window.api.browser.preparePageAttach({
      browserPageId: PAGE_ID,
      partition: webview.getAttribute('partition') ?? '',
      url
    })
    if (webview) {
      webview.src = marker
      attached = true
    }
    refreshKinPlayerHost()
  } catch (error) {
    set({ loading: false, error: cleanError(error) })
  }
}

async function search(query: string): Promise<void> {
  set({ open: true, query, searching: true, searchError: null })
  try {
    const results = await window.api.kin.player.search(query, partition())
    if (state.query === query) {
      set({ results, searching: false })
    }
  } catch (error) {
    if (state.query === query) {
      set({ results: null, searching: false, searchError: cleanError(error) })
    }
  }
}

async function openInBrowserPane(url: string): Promise<boolean> {
  const store = useAppStore.getState()
  const opened = await store.openBrowserProfileTabInActiveWorkspace(url, null)
  // The new pane is in the workspace; Settings would hide it.
  if (opened && useAppStore.getState().activeView === 'settings') {
    store.closeSettingsPage()
  }
  return opened
}

/** A video link plays, words search, other links open in a Browser pane. Empty input reopens the last video. */
export async function openKinPlayer(input: string): Promise<void> {
  const target = kinPlayerTarget(input)
  if (!target) {
    set({ open: true })
    const last = localStorage.getItem(LAST_URL_KEY)
    if (!state.video && last && isKinVideoPage(last)) {
      await play(last)
    }
    return
  }
  if (target.kind === 'video') {
    await play(target.url)
  } else if (target.kind === 'search') {
    await search(target.query)
  } else {
    await openInBrowserPane(target.url)
  }
}

export function playKinResult(id: string): void {
  void play(kinWatchUrl(id))
}

export function clearKinPlayerResults(): void {
  set({ query: '', results: null, searching: false, searchError: null })
}

/** Ends the page and frees its memory. */
export function closeKinPlayer(): void {
  webview?.remove()
  webview = null
  attached = false
  refreshKinPlayerHost()
  set(CLOSED)
}

const TOGGLE_SCRIPT = `(() => {
  const v = document.querySelector('#movie_player video') || document.querySelector('video')
  if (!v) return null
  if (v.paused) { v.play() } else { v.pause() }
  return !v.paused
})()`

export function toggleKinPlayer(): void {
  if (!webview || !attached) {
    return
  }
  void webview
    .executeJavaScript(TOGGLE_SCRIPT, true)
    .then((playing: boolean | null) => {
      if (playing !== null) {
        set({ playing })
      }
    })
    .catch(() => {})
}

export function muteKinPlayer(muted: boolean): void {
  if (!webview || !attached) {
    return
  }
  webview.setAudioMuted(muted)
  set({ muted })
}

/** Lowers the video while Kin speaks, and puts it back after. A volume you change meanwhile stays. */
export function quietKinPlayer(quiet: boolean): void {
  if (!webview || !attached) {
    return
  }
  void webview.executeJavaScript(quiet ? QUIET_SCRIPT : LOUD_SCRIPT).catch(() => {})
}

const QUIET_SCRIPT = `(() => {
  const v = document.querySelector('#movie_player video') || document.querySelector('video')
  if (!v || window.__kinQuiet) return
  const low = v.volume * 0.25
  window.__kinQuiet = { v, was: v.volume, low }
  v.volume = low
})()`
const LOUD_SCRIPT = `(() => {
  const q = window.__kinQuiet
  window.__kinQuiet = null
  if (q && Math.abs(q.v.volume - q.low) < 0.01) q.v.volume = q.was
})()`

/** Opens the video (from the same second) or the search big in a Browser pane. */
export async function expandKinPlayer(): Promise<void> {
  let url = state.query ? kinSearchPageUrl(state.query) : 'https://www.youtube.com/'
  if (state.video) {
    url = state.video
    const seconds = await webview
      ?.executeJavaScript('Math.floor(document.querySelector("video")?.currentTime ?? 0)')
      .catch(() => 0)
    if (typeof seconds === 'number' && seconds > 0) {
      const resume = new URL(url)
      resume.searchParams.set('t', `${seconds}s`)
      url = resume.toString()
    }
  }
  if (await openInBrowserPane(url)) {
    closeKinPlayer()
  }
}
