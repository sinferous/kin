import { describe, expect, it } from 'vitest'
import { kinAccelerator, kinKeyLabel } from './kin-key-label'

const press = (code: string, mods = '') => ({
  code,
  ctrlKey: mods.includes('c'),
  shiftKey: mods.includes('s'),
  altKey: mods.includes('a'),
  metaKey: mods.includes('m')
})

describe('kinAccelerator', () => {
  it.each([
    [press('Space', 'cs'), 'Control+Shift+Space'],
    [press('Space', 'csa'), 'Control+Shift+Alt+Space'],
    [press('KeyK', 'a'), 'Alt+K'],
    [press('Digit1', 'c'), 'Control+1'],
    [press('ArrowUp', 'c'), 'Control+Up'],
    [press('F9'), 'F9']
  ])('%j is %s', (key, expected) => expect(kinAccelerator(key, 'win32')).toBe(expected))

  it('takes Cmd on a Mac only', () => {
    expect(kinAccelerator(press('KeyK', 'ms'), 'darwin')).toBe('Command+Shift+K')
    expect(kinAccelerator(press('KeyK', 'ms'), 'win32')).toBeNull()
  })

  it('refuses keys that other apps need to type', () => {
    expect(kinAccelerator(press('KeyA'))).toBeNull()
    expect(kinAccelerator(press('KeyA', 's'))).toBeNull()
    expect(kinAccelerator(press('ControlLeft', 'c'))).toBeNull()
    expect(kinAccelerator(press('Escape', 'c'))).toBeNull()
  })
})

it('shows the key as on the keyboard', () => {
  expect(kinKeyLabel('Control+Shift+Alt+Space', 'win32')).toBe('Ctrl+Shift+Alt+Space')
  expect(kinKeyLabel('Control+Shift+Alt+Space', 'darwin')).toBe('Ctrl+Shift+Option+Space')
  expect(kinKeyLabel('Command+K', 'darwin')).toBe('Cmd+K')
})
