// Kin night queue: one task, with its place in the queue or its result.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, CircleHelp, Pencil, Play, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import {
  moveKinNightTask,
  requeueKinNightTask,
  type KinNightTask
} from '../../../../shared/kin/kin-night-queue'
import type { KinDeskTab } from '../desk/use-kin-desk-workspaces'
import { openKinChat } from '../inbox/kin-chat-send'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { KinNightField } from './KinNightField'
import { findKinNightChat } from './kin-night-engine'
import { changeKinNight, patchKinNightTask, removeKinNightTask } from './kin-night-store'
import { kinNightTaskText } from './kin-night-words'

const ICONS = { running: Play, done: Check, stuck: CircleHelp, failed: TriangleAlert }

type Props = {
  task: KinNightTask
  /** Its place between the tasks that wait; 0 when it does not wait. */
  place: number
  last: boolean
  workspaces: readonly KinDeskTab[]
  now: number
}

export function KinNightRow(props: Props): React.JSX.Element {
  const { task, workspaces } = props
  const [editing, setEditing] = useState(false)
  const chat = useAppStore((s) => (task.place ? findKinNightChat(s, task) : null))
  const workspace = workspaces.find((w) => w.key === task.workspace)
  const Icon = task.state === 'queued' ? null : ICONS[task.state]
  const said = kinNightTaskText(task, props.now)

  // The queue can start the task while the user changes it: then the change comes too late.
  if (editing && task.state === 'queued') {
    return (
      <li className="kin-night-row is-editing">
        <KinNightField
          workspaces={workspaces}
          text={task.text}
          workspace={task.workspace}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={(text, place) => {
            patchKinNightTask(task.id, { text: text.trim(), workspace: place })
            setEditing(false)
            return true
          }}
        />
      </li>
    )
  }
  return (
    <li className={cn('kin-night-row', `is-${task.state}`)}>
      <span className="kin-night-mark tabular-nums" aria-hidden="true">
        {Icon ? <Icon className="size-3.5" /> : props.place}
      </span>
      <div className="kin-night-main">
        <p className="kin-night-text" title={task.text}>
          {task.text}
        </p>
        <p className="kin-night-line">
          <span className="kin-night-where">
            <span
              className="kin-dot"
              style={workspace?.color ? { background: workspace.color } : undefined}
            />
            {workspace?.label ?? 'Workspace is gone'}
          </span>
          {said ? <span>{said}</span> : null}
        </p>
        {task.state === 'queued' ? null : (
          <div className="kin-night-more">
            {chat ? (
              <button
                type="button"
                onClick={() => openKinChat(chat) && useKinInboxStore.getState().close()}
              >
                Open the chat
              </button>
            ) : null}
            {task.state === 'stuck' || task.state === 'failed' ? (
              <button
                type="button"
                title="Starts it again in a new chat"
                onClick={() => changeKinNight((night) => requeueKinNightTask(night, task.id))}
              >
                Queue again
              </button>
            ) : null}
          </div>
        )}
      </div>
      <KinNightRowTools {...props} onEdit={() => setEditing(true)} />
    </li>
  )
}

function KinNightRowTools(props: Props & { onEdit: () => void }): React.JSX.Element | null {
  const { task, place, last } = props
  const move = (step: -1 | 1): void =>
    changeKinNight((night) => moveKinNightTask(night, task.id, step))
  if (task.state === 'running') {
    return null
  }
  return (
    <div className="kin-night-tools">
      {task.state === 'queued' ? (
        <>
          <button
            type="button"
            className="kin-icon-btn"
            aria-label="Move up"
            title="Move up"
            disabled={place === 1}
            onClick={() => move(-1)}
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            className="kin-icon-btn"
            aria-label="Move down"
            title="Move down"
            disabled={last}
            onClick={() => move(1)}
          >
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            className="kin-icon-btn"
            aria-label="Change"
            title="Change"
            onClick={props.onEdit}
          >
            <Pencil className="size-3.5" />
          </button>
        </>
      ) : null}
      <button
        type="button"
        className="kin-icon-btn"
        aria-label="Remove"
        title={task.state === 'queued' ? 'Remove' : 'Remove from the list. The chat stays.'}
        onClick={() => removeKinNightTask(task.id)}
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
