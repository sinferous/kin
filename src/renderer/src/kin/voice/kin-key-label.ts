// Kin voice: a system-wide key as people read it, and the key they press as Electron reads it.
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'

/** "Control+Shift+Space" as "Ctrl+Shift+Space". A Mac keyboard says Option and Cmd. */
export function kinKeyLabel(accelerator: string, platform = getShortcutPlatform()): string {
  const label = accelerator.replace(/\bControl\b/g, 'Ctrl')
  return platform === 'darwin'
    ? label.replace(/\bAlt\b/g, 'Option').replace(/\bCommand\b/g, 'Cmd')
    : label
}

const NAMED: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
}

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/**
 * The accelerator for a key press; null when it can't be a system-wide key. It needs Ctrl or Alt,
 * because a plain key would stop working in every other app; F1 to F24 are fine alone. Cmd counts on
 * a Mac; the Windows key belongs to Windows.
 */
export function kinAccelerator(press: KeyPress, platform = getShortcutPlatform()): string | null {
  const command = press.metaKey && platform === 'darwin'
  const plain = /^(?:Key([A-Z])|Digit(\d))$/.exec(press.code)
  const isF = /^F(?:[1-9]|1\d|2[0-4])$/.test(press.code)
  const key = plain?.[1] ?? plain?.[2] ?? (isF ? press.code : NAMED[press.code])
  if (!key || (!isF && !press.ctrlKey && !press.altKey && !command)) {
    return null
  }
  return [
    command && 'Command',
    press.ctrlKey && 'Control',
    press.shiftKey && 'Shift',
    press.altKey && 'Alt',
    key
  ]
    .filter(Boolean)
    .join('+')
}
