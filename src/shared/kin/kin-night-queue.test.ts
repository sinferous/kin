import { describe, expect, it } from 'vitest'
import {
  isKinNightActive,
  kinNightAfterRestart,
  kinNightMax,
  moveKinNightTask,
  readKinNight,
  requeueKinNightTask,
  tonightKinTasks,
  type KinNight,
  type KinNightTask
} from './kin-night-queue'

const task = (id: string, more: Partial<KinNightTask> = {}): KinNightTask => ({
  id,
  text: `Task ${id}`,
  workspace: 'w1',
  state: 'queued',
  addedAt: 1,
  ...more
})
const night = (tasks: KinNightTask[], more: Partial<KinNight> = {}): KinNight => ({
  tasks,
  max: 5,
  since: 0,
  run: null,
  ...more
})
const ids = (n: KinNight): string => n.tasks.map((t) => t.id).join('')

describe('the night queue', () => {
  it('reads a file and leaves bad rows out', () => {
    const good = night([task('a')], { max: 3, since: 8, run: { started: 2 } })
    expect(readKinNight(JSON.parse(JSON.stringify(good)))).toEqual(good)
    expect(
      readKinNight({
        tasks: [task('a'), { id: 'x' }, null, { ...task('b'), state: 'other' }],
        max: 99,
        since: 'x',
        run: { started: 'x' }
      })
    ).toEqual(night([task('a')], { max: 20 }))
    for (const bad of [null, 'text', 4, [], { tasks: 'no' }]) {
      expect(readKinNight(bad)).toEqual(night([]))
    }
  })

  it('does not go on by itself after a restart of Kin', () => {
    const before = night([task('a', { state: 'running' }), task('b')], {
      run: { started: 1 }
    })
    const after = kinNightAfterRestart(before, 9)
    expect(after.run).toBeNull()
    expect(after.tasks[0]).toMatchObject({
      state: 'stuck',
      why: 'Kin was closed while it worked',
      endedAt: 9
    })
    expect(after.tasks[1]).toBe(before.tasks[1])
  })

  it('keeps the PC awake while it runs, and until the last chat ends', () => {
    expect(isKinNightActive(night([task('a')]))).toBe(false)
    expect(isKinNightActive(night([], { run: { started: 0 } }))).toBe(true)
    expect(isKinNightActive(night([task('a', { state: 'running' })]))).toBe(true)
  })

  it('moves a task between the tasks that wait', () => {
    const list = night([task('a'), task('x', { state: 'done' }), task('b'), task('c')])
    expect(ids(moveKinNightTask(list, 'b', -1))).toBe('bxac')
    expect(ids(moveKinNightTask(list, 'b', 1))).toBe('axcb')
    expect(moveKinNightTask(list, 'a', -1)).toBe(list)
    expect(moveKinNightTask(list, 'c', 1)).toBe(list)
    expect(moveKinNightTask(list, 'x', 1)).toBe(list)
  })

  it('puts a task at the end of the queue again, without its old chat', () => {
    const list = night([
      task('a', {
        state: 'stuck',
        why: 'Asks',
        place: 't1',
        session: 's1',
        began: true,
        endedAt: 5
      }),
      task('b')
    ])
    const again = requeueKinNightTask(list, 'a')
    expect(ids(again)).toBe('ba')
    expect(again.tasks[1]).toEqual(task('a'))
    expect(requeueKinNightTask(list, 'b')).toBe(list)
  })

  it('knows the tasks of this night', () => {
    const list = night(
      [
        task('a', { state: 'done', endedAt: 90 }),
        task('b', { state: 'done', endedAt: 110 }),
        task('c')
      ],
      { since: 100 }
    )
    expect(tonightKinTasks(list).map((t) => t.id)).toEqual(['b', 'c'])
  })

  it('keeps the maximum between 1 and 20', () => {
    expect([0, 1, 7.4, 21].map(kinNightMax)).toEqual([1, 1, 7, 20])
  })
})
