import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { besideKinToday } from './kin-today-width'

describe('the round button and the Today column', () => {
  beforeEach(() => vi.stubGlobal('window', { innerWidth: 1600 }))
  afterEach(() => vi.unstubAllGlobals())

  it('goes beside the open column, at the same height', () => {
    expect(besideKinToday({ left: 1540, top: 900 }, true)).toEqual({ left: 1220, top: 900 })
  })

  it('stays where the user put it when nothing is in the way', () => {
    expect(besideKinToday({ left: 1540, top: 900 }, false)).toEqual({ left: 1540, top: 900 })
    expect(besideKinToday({ left: 300, top: 900 }, true)).toEqual({ left: 300, top: 900 })
  })

  it('stays in a very narrow window', () => {
    vi.stubGlobal('window', { innerWidth: 340 })
    expect(besideKinToday({ left: 280, top: 50 }, true).left).toBe(8)
  })
})
