import { describe, expect, it } from 'vitest'
import type { KinMeeting } from './kin-calendar-types'
import type { KinInboxRow } from './kin-inbox-rows'
import {
  buildKinMorning,
  kinDayLine,
  kinGreeting,
  type KinMorningChat,
  type KinMorningInput
} from './kin-morning'
import { emptyKinNight, type KinNightTask } from './kin-night-queue'
import type { KinReminder } from './kin-reminder-types'
import type { KinTask } from './kin-task-types'
import { kinMeeting } from './testing/kin-meeting.test-fixture'

const MIN = 60_000
const HOUR = 60 * MIN
const NOW = new Date(2026, 11, 24, 8, 0).getTime()
const away = { from: NOW - 8 * HOUR, to: NOW, before: 0 }

const task = (id: string, more: Partial<KinNightTask> = {}): KinNightTask => ({
  id,
  text: `Task ${id}`,
  workspace: 'w',
  state: 'done',
  addedAt: 1,
  endedAt: NOW - 3 * HOUR,
  ...more
})
const chat = (key: string, more: Partial<KinMorningChat> = {}): KinMorningChat => ({
  key,
  name: `Site: ${key}`,
  done: true,
  at: NOW - 2 * HOUR,
  ...more
})
const waits = (key: string, line = 'Asks you a question'): KinInboxRow => ({
  id: `${key}|1`,
  key,
  name: `Site: ${key}`,
  since: NOW - HOUR,
  wait: { kind: 'ask', permission: false },
  line,
  message: ''
})
const build = (more: Partial<Omit<KinMorningInput, 'night'>> & { tasks?: KinNightTask[] } = {}) => {
  const { tasks = [], ...rest } = more
  return buildKinMorning({
    away,
    night: { ...emptyKinNight(), tasks },
    waiting: [],
    chats: [],
    chatOf: (t) => t.place ?? null,
    ...rest
  })
}

describe('buildKinMorning', () => {
  it('is empty after a quiet night', () => {
    expect(build()).toEqual({ rows: [], needs: 0, done: 0 })
  })

  it('puts what needs the user first', () => {
    const morning = build({
      tasks: [
        task('a'),
        task('b', { state: 'failed', why: 'Did not start' }),
        task('c', { state: 'stuck', why: 'The chat was closed' }),
        task('d', { state: 'queued', endedAt: undefined })
      ],
      waiting: [waits('q', 'Which colour do you want?')],
      chats: [chat('q'), chat('r')]
    })
    expect(morning.rows.map((row) => [row.state, row.title, row.why])).toEqual([
      ['waits', 'Task c', 'The chat was closed'],
      ['waits', 'Site: q', 'Which colour do you want?'],
      ['failed', 'Task b', 'Did not start'],
      ['done', 'Task a', ''],
      ['done', 'Site: r', '']
    ])
    expect(morning).toMatchObject({ needs: 3, done: 2 })
  })

  it('shows a night task and its chat only once', () => {
    const morning = build({
      tasks: [
        task('a', { place: 'x' }),
        task('b', { state: 'stuck', place: 'y', why: 'Old line' })
      ],
      waiting: [waits('y', 'Asks for your permission')],
      chats: [chat('x'), chat('y', { done: false })]
    })
    expect(morning.rows.map((row) => [row.id, row.state, row.why, row.chat])).toEqual([
      ['b', 'waits', 'Asks for your permission', 'y'],
      ['a', 'done', '', 'x']
    ])
  })

  it('follows a stuck task after the user answered it', () => {
    const stuck = task('a', { state: 'stuck', place: 'x', why: 'Asks for your permission' })
    const states = (x: Partial<KinMorningChat>) =>
      build({ tasks: [stuck], chats: [chat('x', x)] }).rows.map((row) => row.state)
    // It works again, then it is done.
    expect(states({ done: false, at: NOW + MIN })).toEqual([])
    expect(states({ done: true, at: NOW + 5 * MIN })).toEqual(['done'])
    // The same turn hangs since before.
    expect(states({ done: false, at: NOW - 6 * HOUR })).toEqual(['waits'])
  })

  it('leaves out what ended before, or while the user was here', () => {
    const chats = [
      chat('early', { at: away.from }),
      chat('late', { at: NOW + MIN }),
      chat('works', { done: false })
    ]
    const old = task('old', { endedAt: NOW - 9 * HOUR })
    expect(build({ chats }).rows).toEqual([])
    expect(build({ tasks: [old] }).done).toBe(1)
    // The card before had it.
    expect(build({ tasks: [old], away: { ...away, before: NOW - 9 * HOUR } }).done).toBe(0)
    expect(build({ tasks: [task('older', { endedAt: NOW - 25 * HOUR })] }).done).toBe(0)
  })
})

it('kinGreeting knows the morning', () => {
  const at = (hour: number): string => kinGreeting(new Date(2026, 11, 24, hour).getTime())
  expect([3, 4, 11, 12, 20].map(at)).toEqual([
    'Welcome back',
    'Good morning',
    'Good morning',
    'Welcome back',
    'Welcome back'
  ])
})

describe('kinDayLine', () => {
  const meeting = (hour: number, more: Partial<KinMeeting> = {}): KinMeeting =>
    kinMeeting(new Date(2026, 11, 24, hour).getTime(), more)
  const due = (hour: number, more: Partial<KinReminder> = {}): KinReminder => ({
    id: `r${hour}`,
    title: 'Pay',
    dueAt: new Date(2026, 11, 24, hour).getTime(),
    kind: 'reminder',
    repeat: 'none',
    createdAt: 1,
    doneAt: null,
    firedOffsets: [],
    ...more
  })

  const kinTask = (day: string | null, more: Partial<KinTask> = {}): KinTask => ({
    id: 't',
    listId: 'l',
    title: 'Call',
    notes: '',
    due: day,
    doneAt: null,
    parentId: null,
    assigned: false,
    ...more
  })

  it('says only what it knows', () => {
    expect(kinDayLine({ now: NOW, meetings: null, reminders: [], tasks: [] })).toBe('Nothing due')
    expect(kinDayLine({ now: NOW, meetings: [], reminders: [], tasks: [] })).toBe(
      'No meetings and nothing due'
    )
  })

  it('counts the rest of the day', () => {
    const meetings = [meeting(14), meeting(10), meeting(7), meeting(34)]
    expect(kinDayLine({ now: NOW, meetings, reminders: [], tasks: [] })).toBe(
      '2 meetings, next at 10:00 AM'
    )
    expect(kinDayLine({ now: NOW, meetings: [meeting(10)], reminders: [], tasks: [] })).toBe(
      '1 meeting at 10:00 AM'
    )
    // One runs now, and no other comes.
    const runs = meeting(7, { endMs: NOW + HOUR })
    expect(kinDayLine({ now: NOW, meetings: [runs], reminders: [], tasks: [] })).toBe('1 meeting')
    const reminders = [
      due(17, { kind: 'deadline' }),
      due(9),
      due(18),
      due(7),
      due(12, { doneAt: 5 }),
      due(30)
    ]
    const holiday = meeting(0, { allDay: true, endMs: NOW + 16 * HOUR })
    expect(kinDayLine({ now: NOW, meetings: [holiday], reminders, tasks: [] })).toBe(
      '1 all-day event, 1 deadline, 2 reminders, 1 late'
    )
  })

  it('counts the tasks of today, and those that are late', () => {
    const tasks = [
      kinTask('2026-12-24'),
      kinTask('2026-12-24'),
      kinTask('2026-12-24', { doneAt: 5 }),
      kinTask('2026-12-20'),
      kinTask('2026-12-25'),
      kinTask(null)
    ]
    expect(kinDayLine({ now: NOW, meetings: [], reminders: [due(7)], tasks })).toBe(
      '2 tasks today, 2 late'
    )
  })
})
