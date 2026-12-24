// Kin tasks: what the form of a task has while the user types.
import type { KinTask, KinTaskInput } from '../../../../shared/kin/kin-task-types'
import { kinDateText } from '../../../../shared/kin/kin-time'
import { addDays, startOfDay } from '../reminders/kin-reminder-time'

/** `due` as the date field has it: empty for no date. */
export type KinTaskDraft = { title: string; notes: string; due: string }

export function taskDraft(task: KinTask | null): KinTaskDraft {
  return { title: task?.title ?? '', notes: task?.notes ?? '', due: task?.due ?? '' }
}

export function draftTask({ title, notes, due }: KinTaskDraft): KinTaskInput {
  return { title: title.trim(), notes: notes.trim(), due: due || null }
}

/** Only what the user changed, so a change on the phone at the same time stays. */
export function draftChanges(task: KinTask, draft: KinTaskDraft): Partial<KinTaskInput> {
  const { title, notes, due } = draftTask(draft)
  return {
    ...(title === task.title ? {} : { title }),
    ...(notes === task.notes.trim() ? {} : { notes }),
    ...(due === task.due ? {} : { due })
  }
}

/** One-click days. */
export function quickDays(now: number): { label: string; due: string }[] {
  const today = startOfDay(now)
  const toMonday = (8 - new Date(now).getDay()) % 7 || 7
  return [
    { label: 'Today', due: kinDateText(today) },
    { label: 'Tomorrow', due: kinDateText(addDays(today, 1)) },
    { label: 'Next Monday', due: kinDateText(addDays(today, toMonday)) }
  ]
}
