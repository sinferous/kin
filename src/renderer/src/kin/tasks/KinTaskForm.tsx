// Kin tasks: the form to add a task or to change one, and the question before a delete.
import { useEffect, useRef, useState } from 'react'
import { KIN_NO_TITLE } from '../../../../shared/kin/kin-calendar-types'
import type { KinTask, KinTaskChange, KinTaskList } from '../../../../shared/kin/kin-task-types'
import { Button } from '@/components/ui/button'
import { draftChanges, draftTask, quickDays, taskDraft } from './kin-task-draft'
import { changeKinTask } from './use-kin-tasks'

/** The list of the last new task, for the next one. */
const LIST_KEY = 'kin.tasks.list'

type Props = {
  /** The task as the user saw it, or null for a new one. */
  task: KinTask | null
  /** How many parts it has. They go with it. */
  parts: number
  lists: readonly KinTaskList[]
  now: number
  onClose: () => void
}

/** Sends one change, and closes when Google has it. */
function useChange(onDone: () => void): {
  busy: boolean
  failure: string | null
  run: (change: KinTaskChange) => Promise<void>
} {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const run = async (change: KinTaskChange): Promise<void> => {
    setBusy(true)
    setFailure(null)
    const answer = await changeKinTask(change)
    if (answer.ok) {
      onDone()
      return
    }
    setFailure(answer.message)
    setBusy(false)
  }
  return { busy, failure, run }
}

function Failure({ text }: { text: string | null }): React.JSX.Element | null {
  return text ? (
    <div className="kin-event-failure" role="alert">
      {text}
    </div>
  ) : null
}

function TaskDelete({
  task,
  parts,
  onClose
}: {
  task: KinTask
  parts: number
  onClose: () => void
}): React.JSX.Element {
  const { busy, failure, run } = useChange(onClose)
  const keepRef = useRef<HTMLButtonElement>(null)
  useEffect(() => keepRef.current?.focus({ preventScroll: true }), [])
  const title = task.title || KIN_NO_TITLE
  return (
    <div
      className="kin-rem-form"
      role="alertdialog"
      aria-label={`Delete ${title}?`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="kin-event-title">Delete “{title}”?</div>
      {parts > 0 ? (
        <div className="kin-rem-hint">
          {parts === 1 ? 'Its subtask goes too.' : `Its ${parts} subtasks go too.`}
        </div>
      ) : null}
      <Failure text={failure} />
      <div className="kin-rem-actions">
        <Button ref={keepRef} variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Keep
        </Button>
        <Button
          variant="destructive"
          size="sm"
          disabled={busy}
          onClick={() => void run({ type: 'delete', id: task.id })}
        >
          {busy ? 'One moment…' : 'Delete'}
        </Button>
      </div>
    </div>
  )
}

function lastList(lists: readonly KinTaskList[]): string {
  const last = localStorage.getItem(LIST_KEY)
  return (lists.find((list) => list.id === last) ?? lists[0])?.id ?? ''
}

export function KinTaskForm({ task, parts, lists, now, onClose }: Props): React.JSX.Element {
  const [draft, setDraft] = useState(() => taskDraft(task))
  const [listId, setListId] = useState(() => task?.listId ?? lastList(lists))
  const [asks, setAsks] = useState(false)
  const { busy, failure, run } = useChange(onClose)
  const formRef = useRef<HTMLFormElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' })
    titleRef.current?.focus({ preventScroll: true })
  }, [])
  if (task && asks) {
    return <TaskDelete task={task} parts={parts} onClose={onClose} />
  }

  const input = draftTask(draft)
  const canSave = !busy && (input.title.length > 0 || task?.title === '')
  const save = (): void => {
    if (!canSave) {
      return
    }
    if (!task) {
      localStorage.setItem(LIST_KEY, listId)
      void run({ type: 'add', listId, input })
      return
    }
    const changes = draftChanges(task, draft)
    if (Object.keys(changes).length === 0) {
      onClose()
      return
    }
    void run({ type: 'change', id: task.id, input: changes })
  }

  return (
    <form
      ref={formRef}
      className="kin-rem-form"
      aria-label={task ? `Change ${task.title || KIN_NO_TITLE}` : 'New task'}
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <input
        ref={titleRef}
        className="kin-rem-input"
        placeholder="What to do"
        value={draft.title}
        maxLength={1024}
        onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        aria-label="Title"
      />
      <textarea
        className="kin-rem-input kin-task-text scrollbar-sleek"
        placeholder="Notes"
        value={draft.notes}
        maxLength={8192}
        onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
        aria-label="Notes"
      />
      <div className="kin-task-day">
        <input
          type="date"
          className="kin-rem-input"
          value={draft.due}
          onChange={(event) => setDraft({ ...draft, due: event.target.value })}
          aria-label="Date"
        />
        {draft.due ? (
          <button
            type="button"
            className="kin-chip"
            onClick={() => setDraft({ ...draft, due: '' })}
          >
            No date
          </button>
        ) : null}
      </div>
      <div className="kin-chips">
        {quickDays(now).map(({ label, due }) => (
          <button
            key={label}
            type="button"
            className="kin-chip"
            onClick={() => setDraft({ ...draft, due })}
          >
            {label}
          </button>
        ))}
      </div>
      {!task && lists.length > 1 ? (
        <select
          className="kin-rem-input"
          value={listId}
          onChange={(event) => setListId(event.target.value)}
          aria-label="List"
        >
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.title}
            </option>
          ))}
        </select>
      ) : null}
      {task?.assigned ? (
        <div className="kin-rem-hint">
          This task comes from a document or a chat. Delete it there.
        </div>
      ) : null}
      <Failure text={failure} />
      <div className="kin-rem-actions">
        {task && !task.assigned ? (
          <Button
            type="button"
            variant="ghost-muted-destructive"
            size="sm"
            className="mr-auto"
            disabled={busy}
            onClick={() => setAsks(true)}
          >
            Delete
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          {busy ? 'Saving…' : task ? 'Save' : 'Add'}
        </Button>
      </div>
    </form>
  )
}
