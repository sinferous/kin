// Kin tasks: which Google Tasks the Today column shows, and in which order.
import type { KinTask } from '../../../../shared/kin/kin-task-types'
import { kinDateText } from '../../../../shared/kin/kin-time'
import { formatDay, fromInputs, startOfDay } from '../reminders/kin-reminder-time'

export type KinTaskRow = {
  task: KinTask
  /** It stands right below the task that it is a part of. */
  under: boolean
  /** If not: the title of that task. */
  partOf: string | null
  /** The day of a late task. For all others, the name of the group says it. */
  lateDay: string | null
}
export type KinTaskGroup = { label: string; rows: KinTaskRow[] }

const dayName = (day: string, now: number): string =>
  formatDay(fromInputs(day, '00:00') ?? now, now)

/** Late, today, each later day, no date, done today. In a group, the order is Google's. */
export function kinTaskGroups(tasks: readonly KinTask[], now: number): KinTaskGroup[] {
  const today = kinDateText(now)
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const wholeOf = (task: KinTask): KinTask | undefined => byId.get(task.parentId ?? '')
  const isOpen = (task: KinTask | undefined): boolean => task?.doneAt === null
  /** A part without its own day stays with its task. */
  const dayOf = (task: KinTask): string => {
    const whole = wholeOf(task)
    return task.due ?? (isOpen(whole) ? whole?.due : null) ?? ''
  }
  const row = (task: KinTask): KinTaskRow => {
    const whole = wholeOf(task)
    const day = dayOf(task)
    const under = whole !== undefined && isOpen(whole) && isOpen(task) && dayOf(whole) === day
    const late = isOpen(task) && day !== '' && day < today
    return {
      task,
      under,
      partOf: whole && !under ? whole.title : null,
      lateDay: late ? dayName(day, now) : null
    }
  }

  const open = tasks.filter(isOpen)
  const days = [...new Set(open.map(dayOf))].sort()
  const on = (day: string): KinTaskRow[] => open.filter((task) => dayOf(task) === day).map(row)
  const doneToday = tasks
    .filter((task) => (task.doneAt ?? 0) >= startOfDay(now))
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  return [
    { label: 'Late', rows: days.filter((day) => day !== '' && day < today).flatMap(on) },
    ...days
      .filter((day) => day >= today)
      .map((day) => ({ label: dayName(day, now), rows: on(day) })),
    { label: 'No date', rows: on('') },
    { label: 'Done today', rows: doneToday.map(row) }
  ].filter((group) => group.rows.length > 0)
}

/** The first rows of all groups together. */
export function firstRows(groups: readonly KinTaskGroup[], max: number): KinTaskGroup[] {
  let left = max
  return groups.flatMap((group) => {
    const rows = group.rows.slice(0, left)
    left -= rows.length
    return rows.length > 0 ? [{ ...group, rows }] : []
  })
}
