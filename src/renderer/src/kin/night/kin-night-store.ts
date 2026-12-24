// Kin night queue: the list in the window. The main process keeps it on the disk.
import { create } from 'zustand'
import {
  emptyKinNight,
  kinNightMax,
  type KinNight,
  type KinNightTask
} from '../../../../shared/kin/kin-night-queue'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { KinNightHold } from '../../../../shared/kin/kin-night-rules'

type KinNightState = {
  night: KinNight
  /** False until the list came from the disk: a change before that would delete it. */
  ready: boolean
  /** Why the next task waits. */
  hold: KinNightHold
  /** The new task that the user still writes. */
  draft: string
}

export const useKinNightStore = create<KinNightState>(() => ({
  night: emptyKinNight(),
  ready: false,
  hold: null,
  draft: ''
}))

export async function loadKinNightStore(): Promise<void> {
  if (!useKinNightStore.getState().ready) {
    const night = await window.api.kin.night.load()
    useKinNightStore.setState({ night, ready: true })
  }
}

/** The same object from `change` means that nothing changed. */
export function changeKinNight(change: (night: KinNight) => KinNight): void {
  const { night, ready } = useKinNightStore.getState()
  const next = ready ? change(night) : night
  if (next !== night) {
    useKinNightStore.setState({ night: next })
    void window.api.kin.night.save(next).catch((error: unknown) => {
      console.warn('[kin-night] could not save the queue:', error)
    })
  }
}

export function patchKinNightTask(id: string, patch: Partial<KinNightTask>): void {
  changeKinNight((night) => ({
    ...night,
    tasks: night.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task))
  }))
}

/** False when there is nothing to do or no workspace to do it in. */
export function addKinNightTask(text: string, workspace: string): boolean {
  const task: KinNightTask = {
    id: createNonSecureContextUuid(),
    text: text.trim(),
    workspace,
    state: 'queued',
    addedAt: Date.now()
  }
  if (!task.text || !workspace || !useKinNightStore.getState().ready) {
    return false
  }
  changeKinNight((night) => ({ ...night, tasks: [...night.tasks, task] }))
  return true
}

export function removeKinNightTask(id: string): void {
  changeKinNight((night) => ({
    ...night,
    // The chat of a running task goes on, so its row stays too.
    tasks: night.tasks.filter((task) => task.id !== id || task.state === 'running')
  }))
}

export function clearKinNightResults(): void {
  changeKinNight((night) => ({
    ...night,
    tasks: night.tasks.filter((task) => task.state === 'queued' || task.state === 'running')
  }))
}

export function setKinNightMax(max: number): void {
  changeKinNight((night) => ({ ...night, max: kinNightMax(max) }))
}

export function startKinNight(): void {
  changeKinNight((night) =>
    night.run ? night : { ...night, since: Date.now(), run: { started: 0 } }
  )
}

/** No new task starts. A chat that works already goes on. */
export function stopKinNight(): void {
  changeKinNight((night) => (night.run ? { ...night, run: null } : night))
  useKinNightStore.setState({ hold: null })
}
