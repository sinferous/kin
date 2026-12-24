// Kin night queue: the tab "Tonight". What Kin does while the user is away, and how it went.
import '../kin-night.css'
import { Minus, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import {
  KIN_NIGHT_MAX_TASKS,
  tonightKinTasks,
  type KinNight
} from '../../../../shared/kin/kin-night-queue'
import { kinWorkspaces } from '../desk/use-kin-desk-workspaces'
import { KinNightField } from './KinNightField'
import { KinNightRow } from './KinNightRow'
import {
  addKinNightTask,
  clearKinNightResults,
  setKinNightMax,
  startKinNight,
  stopKinNight,
  useKinNightStore
} from './kin-night-store'
import { kinNightHead, kinNightHoldText } from './kin-night-words'

export function KinNightTray(props: { now: number }): React.JSX.Element {
  const night = useKinNightStore((s) => s.night)
  const state = useAppStore(
    useShallow((s) => ({
      worktreesByRepo: s.worktreesByRepo,
      folderWorkspaces: s.folderWorkspaces,
      repos: s.repos,
      tabsByWorktree: s.tabsByWorktree
    }))
  )
  const activeKey = useAppStore((s) => s.activeWorkspaceKey ?? null)
  const workspaces = useMemo(() => kinWorkspaces(state), [state])
  const active = workspaces.find((w) => w.matchKey === activeKey) ?? workspaces[0]
  const open = night.tasks.filter((t) => t.state === 'queued' || t.state === 'running')
  const queued = open.filter((t) => t.state === 'queued')
  const results = night.tasks
    .filter((t) => t.endedAt !== undefined)
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  const row = (task: KinNight['tasks'][number]): React.JSX.Element => (
    <KinNightRow
      key={task.id}
      task={task}
      place={queued.indexOf(task) + 1}
      last={queued.at(-1) === task}
      workspaces={workspaces}
      now={props.now}
    />
  )
  return (
    <div className="kin-night">
      <KinNightTop night={night} />
      <KinNightField
        workspaces={workspaces}
        text={useKinNightStore.getState().draft}
        onText={(draft) => useKinNightStore.setState({ draft })}
        workspace={active?.key ?? ''}
        submitLabel="Add"
        onSubmit={addKinNightTask}
      />
      <div className="kin-night-lists">
        {open.length > 0 ? <ul aria-label="Tasks">{open.map(row)}</ul> : null}
        {results.length > 0 ? (
          <>
            <div className="kin-night-heading">
              <h2>Results</h2>
              <button type="button" title="The chats stay." onClick={clearKinNightResults}>
                Clear
              </button>
            </div>
            <ul aria-label="Results">{results.map(row)}</ul>
          </>
        ) : null}
      </div>
    </div>
  )
}

function KinNightTop({ night }: { night: KinNight }): React.JSX.Element {
  const hold = useKinNightStore((s) => s.hold)
  const head = kinNightHead(night)
  const canStart = night.tasks.some((task) => task.state === 'queued')
  const works = night.tasks.some((task) => task.state === 'running')
  return (
    <>
      <div className="kin-night-head">
        {head ? (
          <p className="kin-inbox-big">
            <b className="tabular-nums">{head.count}</b>
            <span>{head.label}</span>
          </p>
        ) : (
          <p className="kin-night-none">Nothing for tonight</p>
        )}
        {night.run ? (
          <button type="button" className="kin-btn" onClick={stopKinNight}>
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="kin-btn is-main"
            disabled={!canStart}
            onClick={startKinNight}
          >
            Start
          </button>
        )}
      </div>
      {head ? (
        <div className="kin-night-bar" aria-hidden="true">
          {tonightKinTasks(night).map((task) => (
            <i key={task.id} className={cn(`is-${task.state}`)} />
          ))}
        </div>
      ) : null}
      {hold ? (
        <p className="kin-night-hold" role="status">
          {kinNightHoldText(hold)}
        </p>
      ) : (
        <p className="kin-night-rule">
          {works && !night.run ? (
            'No new task starts. The open chat goes on.'
          ) : (
            <>
              <span>One after the other, at most</span>
              <KinNightMax max={night.max} />
              <span>a night. The PC stays awake.</span>
            </>
          )}
        </p>
      )}
    </>
  )
}

function KinNightMax({ max }: { max: number }): React.JSX.Element {
  return (
    <span className="kin-night-max" role="group" aria-label="Most tasks a night">
      <button
        type="button"
        aria-label="Fewer"
        disabled={max <= 1}
        onClick={() => setKinNightMax(max - 1)}
      >
        <Minus className="size-3" />
      </button>
      <b className="tabular-nums">{max}</b>
      <button
        type="button"
        aria-label="More"
        disabled={max >= KIN_NIGHT_MAX_TASKS}
        onClick={() => setKinNightMax(max + 1)}
      >
        <Plus className="size-3" />
      </button>
    </span>
  )
}
