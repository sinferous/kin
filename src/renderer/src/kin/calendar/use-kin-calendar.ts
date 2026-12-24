// Kin calendar: the live calendar state from the main process, shared by every view.
import { useEffect, useState } from 'react'
import type {
  KinCalendarAction,
  KinCalendarState,
  KinEventChange,
  KinEventResult
} from '../../../../shared/kin/kin-calendar-types'

let current: KinCalendarState = { status: 'disconnected', hasApp: false, error: null }
const listeners = new Set<(state: KinCalendarState) => void>()
let connected = false

function publish(state: KinCalendarState): void {
  current = state
  for (const listener of listeners) {
    listener(state)
  }
}

function connect(): void {
  const api = window.api?.kin?.calendar
  if (connected || !api) {
    return
  }
  connected = true
  api.onUpdate(publish)
  void api.state().then(publish)
}

export function useKinCalendar(): KinCalendarState {
  const [state, setState] = useState<KinCalendarState>(current)
  useEffect(() => {
    listeners.add(setState)
    connect()
    setState(current)
    return () => {
      listeners.delete(setState)
    }
  }, [])
  return state
}

/** True while a meeting on the calendar runs (not an all-day event). */
export function kinMeetingNow(now: number): boolean {
  connect()
  return (
    current.status === 'connected' &&
    current.meetings.some((m) => !m.allDay && m.startMs <= now && now < m.endMs)
  )
}

export function kinCalendarAction(action: KinCalendarAction): void {
  void window.api?.kin?.calendar.action(action).then(publish)
}

export function joinKinMeeting(key: string): void {
  void window.api?.kin?.calendar.join(key)
}

export function openKinEventPage(key: string): void {
  void window.api?.kin?.calendar.openWeb(key)
}

/** Adds, changes or deletes one event. The list is up to date when the answer comes. */
export async function changeKinEvent(change: KinEventChange): Promise<KinEventResult> {
  const answer = await window.api?.kin?.calendar.change(change).catch(() => undefined)
  return answer ?? { ok: false, reason: 'error', message: 'Kin could not do this. Try again.' }
}
