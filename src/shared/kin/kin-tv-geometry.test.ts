import { describe, expect, it } from 'vitest'
import {
  isKinOwnMediaApp,
  kinTvCoverRect,
  kinTvSourceRect,
  pickKinTvGuest
} from './kin-tv-geometry'

const box = (width: number, height: number) => ({ x: 0, y: 0, width, height })

describe('pickKinTvGuest', () => {
  it('returns null when nothing plays', () => {
    expect(pickKinTvGuest([{ guestId: 1, box: null }], null)).toBeNull()
    expect(pickKinTvGuest([], 3)).toBeNull()
  })

  it('keeps the current page while it plays, even if another video is bigger', () => {
    const candidates = [
      { guestId: 1, box: box(1280, 720) },
      { guestId: 2, box: box(320, 180) }
    ]
    expect(pickKinTvGuest(candidates, 2)).toBe(2)
  })

  it('moves to the biggest playing video when the current page stops', () => {
    const candidates = [
      { guestId: 1, box: box(640, 360) },
      { guestId: 2, box: null },
      { guestId: 3, box: box(1280, 720) }
    ]
    expect(pickKinTvGuest(candidates, 2)).toBe(3)
  })

  it('ignores empty boxes', () => {
    expect(pickKinTvGuest([{ guestId: 1, box: box(0, 200) }], null)).toBeNull()
  })
})

describe('kinTvSourceRect', () => {
  it('scales the box into a frame of the same aspect', () => {
    const rect = kinTvSourceRect(
      { width: 960, height: 540 },
      { width: 1920, height: 1080 },
      { x: 100, y: 50, width: 1280, height: 720 }
    )
    expect(rect).toEqual({ x: 50, y: 25, width: 640, height: 360 })
  })

  it('adds the letterbox offset when the frame aspect differs', () => {
    // 1000x1000 viewport in a 1280x720 frame: scale 0.72, side bars of 280 px.
    const rect = kinTvSourceRect(
      { width: 1280, height: 720 },
      { width: 1000, height: 1000 },
      { x: 0, y: 0, width: 500, height: 500 }
    )
    expect(rect).toEqual({ x: 280, y: 0, width: 360, height: 360 })
  })

  it('clips the box to the viewport, and gives null when it is out of view', () => {
    const frame = { width: 1000, height: 500 }
    const viewport = { width: 1000, height: 500 }
    expect(kinTvSourceRect(frame, viewport, { x: -100, y: 400, width: 400, height: 300 })).toEqual({
      x: 0,
      y: 400,
      width: 300,
      height: 100
    })
    expect(kinTvSourceRect(frame, viewport, { x: 0, y: 600, width: 400, height: 300 })).toBeNull()
  })
})

describe('kinTvCoverRect', () => {
  it('trims the sides of a wide source', () => {
    expect(
      kinTvCoverRect({ x: 0, y: 0, width: 400, height: 100 }, { width: 200, height: 100 })
    ).toEqual({ x: 100, y: 0, width: 200, height: 100 })
  })

  it('trims top and bottom of a tall source', () => {
    expect(
      kinTvCoverRect({ x: 10, y: 0, width: 160, height: 160 }, { width: 16, height: 9 })
    ).toEqual({
      x: 10,
      y: 35,
      width: 160,
      height: 90
    })
  })
})

describe('isKinOwnMediaApp', () => {
  it('knows Kin by its app id, exe name or the dev build', () => {
    expect(isKinOwnMediaApp('com.stablyai.orca')).toBe(true)
    expect(isKinOwnMediaApp('C:\\Programs\\Kin.exe')).toBe(true)
    expect(isKinOwnMediaApp('electron.exe')).toBe(true)
  })

  it('leaves other apps alone', () => {
    expect(isKinOwnMediaApp('chrome.exe')).toBe(false)
    expect(isKinOwnMediaApp('Spotify.exe')).toBe(false)
    expect(isKinOwnMediaApp('Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic')).toBe(false)
  })
})
