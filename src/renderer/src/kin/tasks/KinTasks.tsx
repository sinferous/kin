// Kin tasks: Google Tasks in the Today column. A click on a task opens it above the list, as a
// click on an event does in the calendar.
import { useState } from 'react'
import { AlignLeft, Check, Plus } from 'lucide-react'
import { KIN_NO_TITLE } from '../../../../shared/kin/kin-calendar-types'
import type { KinTask, KinTasksState } from '../../../../shared/kin/kin-task-types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useKinCalendar } from '../calendar/use-kin-calendar'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'
import { firstRows, kinTaskGroups, type KinTaskRow } from './kin-task-groups'
import { KinTaskForm } from './KinTaskForm'
import { changeKinTask, openKinTasksApiPage, refreshKinTasks, useKinTasks } from './use-kin-tasks'

/** Rows shown before "Show all". */
const COLLAPSED_ROWS = 6

function TaskRow({
  row: { task, under, partOf, lateDay },
  list,
  open,
  onOpen,
  onTick
}: {
  row: KinTaskRow
  /** The name of the list, when there is more than one. */
  list: string | null
  open: boolean
  onOpen: () => void
  onTick: () => void
}): React.JSX.Element {
  const done = task.doneAt !== null
  const title = task.title || KIN_NO_TITLE
  const facts = [partOf ? `Part of ${partOf}` : null, list].filter(Boolean).join(' · ')
  return (
    <div
      className={cn('kin-rem kin-task', done && 'is-done', under && 'is-part', open && 'is-open')}
    >
      <button
        type="button"
        className="kin-rem-check"
        aria-label={done ? `Mark ${title} not done` : `Mark ${title} done`}
        onClick={onTick}
      >
        {done ? <Check className="size-3" /> : null}
      </button>
      <button type="button" className="kin-task-open" aria-expanded={open} onClick={onOpen}>
        <span className="kin-task-title" title={title}>
          {title}
        </span>
        {lateDay || facts ? (
          <span className="kin-task-facts">
            {lateDay ? <span className="is-late">{lateDay}</span> : null}
            {lateDay && facts ? ' · ' : null}
            {facts}
          </span>
        ) : null}
      </button>
      {task.notes ? (
        <span className="kin-task-notes" title={task.notes}>
          <AlignLeft className="kin-rem-icon" aria-label="Has notes" />
        </span>
      ) : null}
    </div>
  )
}

function ApiOff(): React.JSX.Element {
  return (
    <div className="kin-offer kin-task-api">
      <p>Google Tasks is off in your Google project. Turn it on one time and wait a few minutes.</p>
      <div className="kin-offer-actions">
        <Button size="sm" onClick={openKinTasksApiPage}>
          Turn it on in Google
        </Button>
        <Button size="sm" variant="ghost" onClick={refreshKinTasks}>
          Try again
        </Button>
      </div>
    </div>
  )
}

function Problem({
  state
}: {
  state: Extract<KinTasksState, { status: 'on' }>
}): React.JSX.Element | null {
  const calendar = useKinCalendar()
  if (state.apiOff) {
    return <ApiOff />
  }
  // The calendar above can say the same, for example that there is no connection.
  const said = calendar.status === 'connected' && calendar.error === state.error
  return state.error && !said ? <div className="kin-cal-note is-error">{state.error}</div> : null
}

function TaskSection({
  state,
  now
}: {
  state: Extract<KinTasksState, { status: 'on' }>
  now: number
}): React.JSX.Element {
  const [open, setOpen] = useState<KinTask | 'new' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const folded = useKinFolded('tasks')
  const { lists, tasks } = state
  const groups = kinTaskGroups(tasks, now)
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0)
  const task = open === 'new' ? null : open

  const show = (next: KinTask | 'new'): void => {
    setFailure(null)
    setOpen(next)
  }
  const tick = async ({ id, title, doneAt }: KinTask): Promise<void> => {
    setFailure(null)
    const answer = await changeKinTask({ type: 'done', id, done: doneAt === null })
    if (!answer.ok) {
      setFailure(`${title || KIN_NO_TITLE}: ${answer.message}`)
    }
  }

  return (
    <section className="kin-block" aria-label="Tasks">
      <KinSectionHead id="tasks" label="Tasks">
        {!folded && open !== 'new' && lists.length > 0 ? (
          <button
            type="button"
            className="kin-rem-add"
            aria-label="Add a task"
            onClick={() => show('new')}
          >
            <Plus className="size-3.5" />
            Add
          </button>
        ) : null}
      </KinSectionHead>
      {folded ? null : (
        <>
          {open ? (
            <KinTaskForm
              key={task?.id ?? 'new'}
              task={task}
              parts={tasks.filter((each) => task && each.parentId === task.id).length}
              lists={lists}
              now={now}
              onClose={() => setOpen(null)}
            />
          ) : null}
          {failure ? (
            <div className="kin-task-failure" role="alert">
              {failure}
            </div>
          ) : null}
          <Problem state={state} />
          {total === 0 && !state.error ? (
            <div className="kin-empty">
              {state.lastSyncAt === null ? 'Kin reads your tasks…' : 'Nothing to do.'}
            </div>
          ) : null}
          {(showAll ? groups : firstRows(groups, COLLAPSED_ROWS)).map(({ label, rows }) => (
            <div key={label} className="kin-rem-group">
              {groups.length > 1 || label !== 'No date' ? (
                <div className={cn('kin-rem-sub', label === 'Late' && 'is-late')}>{label}</div>
              ) : null}
              {rows.map((row) => (
                <TaskRow
                  key={row.task.id}
                  row={row}
                  list={
                    lists.length > 1
                      ? (lists.find((list) => list.id === row.task.listId)?.title ?? null)
                      : null
                  }
                  open={task?.id === row.task.id}
                  onOpen={() => show(row.task)}
                  onTick={() => void tick(row.task)}
                />
              ))}
            </div>
          ))}
          {total > COLLAPSED_ROWS ? (
            <button
              type="button"
              className="kin-rem-more-link"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show less' : `Show all ${total}`}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}

export function KinTasks({ now }: { now: number }): React.JSX.Element | null {
  const state = useKinTasks()
  return state.status === 'on' ? <TaskSection state={state} now={now} /> : null
}
