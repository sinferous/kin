// Kin voice: system-wide keys. They work while any app is in front, and only report a press
// (never a release), so the key is press to start and press to stop.
import { globalShortcut } from 'electron'

/** Registers `accelerator` in place of `previous`. False when it is not valid or another app has it. */
export function setGlobalKey(previous: string, accelerator: string, onPress: () => void): boolean {
  releaseGlobalKey(previous)
  if (!accelerator) {
    return true
  }
  try {
    return globalShortcut.register(accelerator, onPress)
  } catch (error) {
    console.warn('[kin-voice] key not valid:', (error as Error).message)
    return false
  }
}

export function releaseGlobalKey(accelerator: string): void {
  if (!accelerator) {
    return
  }
  try {
    globalShortcut.unregister(accelerator)
  } catch {
    // Never registered.
  }
}
