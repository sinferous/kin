import { describe, expect, it } from 'vitest'
import type { KinNight, KinNightTask } from '../../../../shared/kin/kin-night-queue'
import { kinNightHead, kinNightHoldText, kinNightTaskText } from './kin-night-words'

const at = (hour: number, minute: number, day = 24): number =>
  new Date(2026, 11, day, hour, minute).getTime()
const task = (state: KinNightTask['state'], more: Partial<KinNightTask> = {}): KinNightTask => ({
  id: `${state}${Math.random()}`,
  text: 'Fix it',
  workspace: 'w',
  state,
  addedAt: 1,
  ...(state === 'queued' || state === 'running' ? {} : { endedAt: at(2, 0) }),
  ...more
})
const night = (tasks: KinNightTask[], run: KinNight['run'] = null): KinNight => ({
  tasks,
  max: 5,
  since: at(1, 0),
  run
})

describe('the words of the night queue', () => {
  it('says how much is left, or how the night went', () => {
    expect(kinNightHead(night([]))).toBeNull()
    expect(kinNightHead(night([task('queued')]))).toEqual({
      count: 1,
      label: 'task for tonight'
    })
    expect(
      kinNightHead(night([task('done'), task('running'), task('queued')], { started: 2 }))
    ).toEqual({ count: 2, label: 'tasks left' })
    expect(kinNightHead(night([task('done'), task('done'), task('stuck')]))).toEqual({
      count: 2,
      label: 'of 3 tasks done'
    })
    // Results of an earlier night are not this night.
    expect(kinNightHead(night([task('done', { endedAt: at(0, 30) })]))).toBeNull()
  })

  it('says why it waits', () => {
    const GB = 1024 ** 3
    expect(kinNightHoldText(null)).toBe('')
    expect(kinNightHoldText({ kind: 'ram', free: 4.23 * GB, needed: 6 * GB })).toBe(
      'Waits for memory. 4.2 GB is free, a new chat needs 6 GB.'
    )
    expect(kinNightHoldText({ kind: 'limit', usedPercent: 92.4, resetsAt: at(3, 10) })).toBe(
      'Waits. 92% of the 5-hour limit is used. It starts again at 3:10 AM.'
    )
    expect(kinNightHoldText({ kind: 'limit', usedPercent: 100, resetsAt: null })).toBe(
      'Waits. 100% of the 5-hour limit is used.'
    )
  })

  it('says what happened to a task', () => {
    const now = at(8, 0)
    expect(kinNightTaskText(task('queued'), now)).toBe('')
    expect(kinNightTaskText(task('running', { startedAt: at(1, 5) }), now)).toBe(
      'Works since 1:05 AM'
    )
    expect(kinNightTaskText(task('stuck', { why: 'Asks you a question' }), now)).toBe(
      'Stuck at 2:00 AM: Asks you a question'
    )
    expect(kinNightTaskText(task('done', { endedAt: at(23, 40, 23) }), now)).toMatch(
      /^Done at .*23.*, 11:40 PM$/
    )
  })
})
