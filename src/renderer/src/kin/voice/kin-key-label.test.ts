import { describe, expect, it } from 'vitest'
import { kinAccelerator, kinKeyLabel } from './kin-key-label'

const press = (code: string, mods = '') => ({
  code,
  ctrlKey: mods.includes('c'),
  shiftKey: mods.includes('s'),
  altKey: mods.includes('a')
})

describe('kinAccelerator', () => {
  it.each([
    [press('Space', 'cs'), 'Control+Shift+Space'],
    [press('Space', 'csa'), 'Control+Shift+Alt+Space'],
    [press('KeyK', 'a'), 'Alt+K'],
    [press('Digit1', 'c'), 'Control+1'],
    [press('ArrowUp', 'c'), 'Control+Up'],
    [press('F9'), 'F9']
  ])('%j is %s', (key, expected) => expect(kinAccelerator(key)).toBe(expected))

  it('refuses keys that other apps need to type', () => {
    expect(kinAccelerator(press('KeyA'))).toBeNull()
    expect(kinAccelerator(press('KeyA', 's'))).toBeNull()
    expect(kinAccelerator(press('ControlLeft', 'c'))).toBeNull()
    expect(kinAccelerator(press('Escape', 'c'))).toBeNull()
  })
})

it('shows the key as on the keyboard', () => {
  expect(kinKeyLabel('Control+Shift+Space')).toBe('Ctrl+Shift+Space')
})
