// Kin update: the state from the main process, shared by the top bar and Settings.
import { useEffect } from 'react'
import { create } from 'zustand'
import type { KinUpdateState } from '../../../../shared/kin/kin-update-types'

const useStore = create<{ state: KinUpdateState | null }>(() => ({ state: null }))
let connected = false

function connect(): void {
  const api = window.api?.kin?.update
  if (connected || !api) {
    return
  }
  // One connection for the window's lifetime.
  connected = true
  const show = (state: KinUpdateState): void => useStore.setState({ state })
  api.onUpdate(show)
  void api.state().then(show, (error: unknown) => {
    console.warn('[kin-update] could not read the state:', error)
  })
}

/** Null until the first answer, and in a browser. */
export function useKinUpdate(): KinUpdateState | null {
  useEffect(connect, [])
  return useStore((s) => s.state)
}

/** Checks the installer. When it is right, Kin saves its state and closes here. */
export async function updateKinNow(): Promise<void> {
  const { update } = window.api.kin
  if (!(await update.prepare())) {
    return
  }
  try {
    await window.api.app.restart()
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    await update.cancel(`Kin could not close: ${reason}`)
  }
}
