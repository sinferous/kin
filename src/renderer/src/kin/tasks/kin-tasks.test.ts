import { describe, expect, it } from 'vitest'
import type { KinTask } from '../../../../shared/kin/kin-task-types'
import { draftChanges, draftTask, quickDays, taskDraft } from './kin-task-draft'
import { firstRows, kinTaskGroups } from './kin-task-groups'

// A Thursday, 3 PM.
const NOW = new Date(2026, 11, 24, 15).getTime()
const task = (id: string, more: Partial<KinTask> = {}): KinTask => ({
  id,
  listId: 'list',
  title: id,
  notes: '',
  due: null,
  doneAt: null,
  parentId: null,
  assigned: false,
  ...more
})
const shape = (tasks: KinTask[]) =>
  kinTaskGroups(tasks, NOW).map(({ label, rows }) => [label, ...rows.map((row) => row.task.id)])

describe('kinTaskGroups', () => {
  it('puts late tasks first, then each day, then those without a date', () => {
    expect(
      shape([
        task('any'),
        task('far', { due: '2027-01-15' }),
        task('today', { due: '2026-12-24' }),
        task('late2', { due: '2026-12-23' }),
        task('tomorrow', { due: '2026-12-25' }),
        task('late1', { due: '2026-12-01' }),
        task('today2', { due: '2026-12-24' })
      ])
    ).toEqual([
      ['Late', 'late1', 'late2'],
      ['Today', 'today', 'today2'],
      ['Tomorrow', 'tomorrow'],
      [expect.stringMatching(/15/), 'far'],
      ['No date', 'any']
    ])
  })

  it('names the day of a late task', () => {
    const [late] = kinTaskGroups([task('a', { due: '2026-12-23' })], NOW)
    expect(late.rows[0].lateDay).toBe('Yesterday')
    const [today] = kinTaskGroups([task('a', { due: '2026-12-24' })], NOW)
    expect(today.rows[0].lateDay).toBeNull()
  })

  it('keeps a part with its task, unless it has its own day', () => {
    const groups = kinTaskGroups(
      [
        task('plan', { due: '2026-12-25' }),
        task('texts', { parentId: 'plan' }),
        task('photos', { parentId: 'plan', due: '2026-12-24' }),
        task('lost', { parentId: 'not here' })
      ],
      NOW
    )
    expect(
      groups.map(({ label, rows }) => [
        label,
        ...rows.map(({ task: { id }, under, partOf }) => ({ id, under, partOf }))
      ])
    ).toEqual([
      ['Today', { id: 'photos', under: false, partOf: 'plan' }],
      [
        'Tomorrow',
        { id: 'plan', under: false, partOf: null },
        { id: 'texts', under: true, partOf: null }
      ],
      ['No date', { id: 'lost', under: false, partOf: null }]
    ])
  })

  it('shows what is done today, the newest first', () => {
    const at = (hour: number): number => new Date(2026, 11, 24, hour).getTime()
    const done = { due: '2026-12-01' }
    expect(
      shape([
        task('early', { ...done, doneAt: at(9) }),
        task('new', { ...done, doneAt: at(14) }),
        task('yesterday', { doneAt: at(-3) }),
        task('part', { parentId: 'new' })
      ])
    ).toEqual([
      ['No date', 'part'],
      ['Done today', 'new', 'early']
    ])
  })
})

describe('firstRows', () => {
  it('counts the rows of all groups together', () => {
    const groups = kinTaskGroups(
      [task('a', { due: '2026-12-01' }), task('b', { due: '2026-12-24' }), task('c'), task('d')],
      NOW
    )
    const ids = (max: number): string[][] =>
      firstRows(groups, max).map((group) => group.rows.map((row) => row.task.id))
    expect(ids(3)).toEqual([['a'], ['b'], ['c']])
    expect(ids(2)).toEqual([['a'], ['b']])
    expect(ids(10)).toEqual([['a'], ['b'], ['c', 'd']])
  })
})

describe('the form of a task', () => {
  const call = task('call', { title: 'Call Ana', notes: 'About the paper\n', due: '2026-12-24' })

  it('sends only what the user changed', () => {
    expect(draftChanges(call, taskDraft(call))).toEqual({})
    expect(draftChanges(call, { ...taskDraft(call), due: '' })).toEqual({ due: null })
    expect(draftChanges(call, { title: ' Call Ben ', notes: '', due: '2026-12-24' })).toEqual({
      title: 'Call Ben',
      notes: ''
    })
  })

  it('makes a new task', () => {
    expect(draftTask({ ...taskDraft(null), title: 'Book the room ' })).toEqual({
      title: 'Book the room',
      notes: '',
      due: null
    })
  })

  it.each([
    ['Thursday', NOW, '2026-12-28'],
    ['Sunday', new Date(2026, 11, 27, 23).getTime(), '2026-12-28'],
    ['Monday', new Date(2026, 11, 28, 1).getTime(), '2027-01-04']
  ])('finds the next Monday on a %s', (_day, now, monday) => {
    expect(quickDays(now).at(-1)).toEqual({ label: 'Next Monday', due: monday })
  })
})
