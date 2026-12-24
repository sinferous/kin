// Kin voice: a system-wide key as people read it, and the key they press as Electron reads it.

/** "Control+Shift+Space" as "Ctrl+Shift+Space". */
export function kinKeyLabel(accelerator: string): string {
  return accelerator.replace(/\b(?:Control|CommandOrControl)\b/g, 'Ctrl')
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

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey'>

/**
 * The accelerator for a key press; null when it can't be a system-wide key. It needs Ctrl or Alt,
 * because a plain key would stop working in every other app; F1 to F24 are fine alone.
 */
export function kinAccelerator(press: KeyPress): string | null {
  const plain = /^(?:Key([A-Z])|Digit(\d))$/.exec(press.code)
  const isF = /^F(?:[1-9]|1\d|2[0-4])$/.test(press.code)
  const key = plain?.[1] ?? plain?.[2] ?? (isF ? press.code : NAMED[press.code])
  if (!key || (!isF && !press.ctrlKey && !press.altKey)) {
    return null
  }
  return [press.ctrlKey && 'Control', press.shiftKey && 'Shift', press.altKey && 'Alt', key]
    .filter(Boolean)
    .join('+')
}
