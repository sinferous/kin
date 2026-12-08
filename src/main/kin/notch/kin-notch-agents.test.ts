import { describe, expect, it } from 'vitest'
import { KinNotchAgents, STALE_MS } from './kin-notch-agents'

describe('KinNotchAgents', () => {
  it('shows working, then finished once, then nothing new', () => {
    const a = new KinNotchAgents()
    expect(a.update('p1', 'working', 0)).toEqual({
      state: 'working',
      text: 'Kin is working'
    })
    expect(a.update('p1', 'working', 10)).toBeNull()
    expect(a.update('p1', 'done', 20)).toEqual({ state: 'done', text: 'Kin finished' })
    expect(a.update('p1', 'done', 30)).toEqual({ state: 'idle', text: '' })
  })

  it('puts waiting ahead of working and counts panes', () => {
    const a = new KinNotchAgents()
    a.update('p1', 'working', 0)
    expect(a.update('p2', 'working', 0)).toEqual({
      state: 'working',
      text: '2 agents working'
    })
    expect(a.update('p2', 'waiting', 1)).toEqual({
      state: 'waiting',
      text: 'Kin is waiting for you'
    })
    expect(a.update('p1', 'blocked', 2)).toEqual({
      state: 'waiting',
      text: '2 agents waiting for you'
    })
  })

  it('does not say finished while another agent still works', () => {
    const a = new KinNotchAgents()
    a.update('p1', 'working', 0)
    a.update('p2', 'working', 0)
    expect(a.update('p1', 'done', 5)).toEqual({
      state: 'working',
      text: 'Kin is working'
    })
  })

  it('forgets closed and stale panes', () => {
    const a = new KinNotchAgents()
    a.update('p1', 'working', 0)
    expect(a.drop('p1', 1)).toEqual({ state: 'idle', text: '' })
    expect(a.drop('p1', 2)).toBeNull()
    a.update('p2', 'waiting', 0)
    expect(a.summary(STALE_MS + 1)).toEqual({ state: 'idle', text: '' })
  })
})
