// Kin tasks: the live tasks from the main process, shared by every view.
import { useEffect, useState } from 'react'
import type {
  KinTaskChange,
  KinTaskResult,
  KinTasksState
} from '../../../../shared/kin/kin-task-types'

let current: KinTasksState = { status: 'off' }
const listeners = new Set<(state: KinTasksState) => void>()
let connected = false

function publish(state: KinTasksState): void {
  current = state
  for (const listener of listeners) {
    listener(state)
  }
}

function connect(): void {
  const api = window.api?.kin?.tasks
  if (connected || !api) {
    return
  }
  // One connection for the window's lifetime: the main process owns the list.
  connected = true
  api.onUpdate(publish)
  void api.state().then(publish)
}

export function useKinTasks(): KinTasksState {
  const [state, setState] = useState<KinTasksState>(current)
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

export function refreshKinTasks(): void {
  void window.api?.kin?.tasks.refresh()
}

export function openKinTasksApiPage(): void {
  void window.api?.kin?.tasks.openApiPage()
}

/** Adds, changes, ticks or deletes one task. The list shows it when the answer comes. */
export async function changeKinTask(change: KinTaskChange): Promise<KinTaskResult> {
  const answer = await window.api?.kin?.tasks.change(change).catch(() => undefined)
  return answer ?? { ok: false, message: 'Kin could not do this. Try again.' }
}
