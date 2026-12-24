// Kin update: the panel "Update ready". What is new, which chats still work, and one button.
import '../kin-update.css'
import { useId, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store/index'
import type { KinUpdateState } from '../../../../shared/kin/kin-update-types'
import { isKinNightActive } from '../../../../shared/kin/kin-night-queue'
import { useKinNightStore } from '../night/kin-night-store'
import { useKinNow } from '../use-kin-now'
import { formatDayInText } from '../reminders/kin-reminder-time'
import {
  kinChangeGroups,
  kinUpdateStatus,
  workingKinChats,
  type KinChangeGroup
} from './kin-update-words'
import { updateKinNow } from './use-kin-update'

const MOST_CHATS = 3

function Chats(): React.JSX.Element | null {
  const chats = useAppStore(useShallow(workingKinChats))
  const nightRuns = useKinNightStore((s) => isKinNightActive(s.night))
  if (chats.length === 0 && !nightRuns) {
    return null
  }
  const one = chats.length === 1
  const more = chats.length - MOST_CHATS
  return (
    <div className="kin-update-chats">
      {chats.length > 0 ? (
        <>
          <h3>{one ? '1 chat still works' : `${chats.length} chats still work`}</h3>
          <ul>
            {chats.slice(0, MOST_CHATS).map((name, index) => (
              // Two chats can have the same name.
              <li key={`${index} ${name}`}>{name}</li>
            ))}
            {more > 0 ? <li className="is-more">and {more} more</li> : null}
          </ul>
          <p>{one ? 'It goes on while Kin restarts.' : 'They go on while Kin restarts.'}</p>
        </>
      ) : null}
      {nightRuns ? <p>The night list stops. Start it again after the restart.</p> : null}
    </div>
  )
}

function Changes(props: { groups: KinChangeGroup[]; more: number }): React.JSX.Element | null {
  if (props.groups.length === 0) {
    return null
  }
  return (
    <div className="kin-update-changes scrollbar-sleek">
      {props.groups.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.texts.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      ))}
      {props.more > 0 ? <p>and {props.more} more</p> : null}
    </div>
  )
}

function Panel(props: {
  state: KinUpdateState
  titleId: string
  onLater: () => void
}): React.JSX.Element {
  const { state, titleId } = props
  const { next, own } = state
  const now = useKinNow(60_000)
  const count = next?.changes.length ?? 0
  const { groups, more } = kinChangeGroups(next?.changes ?? [])
  const busy = state.step !== 'idle'
  return (
    <div className="kin-update">
      <div className="kin-update-head">
        <h2 id={titleId} className={cn(count === 0 && 'is-plain')}>
          {count > 0 ? (
            <>
              <b>{count}</b> {count === 1 ? 'change' : 'changes'} in the new Kin
            </>
          ) : next ? (
            'A new Kin is ready'
          ) : (
            'No update now'
          )}
        </h2>
        {next && own ? (
          <p>
            Built {formatDayInText(next.builtAt, now)}. Yours: {formatDayInText(own.builtAt, now)}.
          </p>
        ) : null}
      </div>
      <Changes groups={groups} more={more} />
      <Chats />
      <div className="kin-update-foot">
        <p className={cn('kin-update-status', state.error && 'is-error')} role="status">
          {kinUpdateStatus(state)}
        </p>
        <div className={cn('kin-update-track', busy && 'is-on')} aria-hidden>
          <span style={{ width: `${busy ? state.percent : 0}%` }} />
        </div>
        <div className="kin-update-actions">
          <Button variant="ghost" size="sm" onClick={props.onLater}>
            Later
          </Button>
          <Button size="sm" disabled={busy || !next} onClick={() => void updateKinNow()}>
            {state.error ? 'Try again' : 'Update and restart'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** A button that opens the panel. It is there only when a newer build waits. */
export function KinUpdatePopover(props: {
  state: KinUpdateState
  children: React.ReactElement
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const titleId = useId()
  // An open panel stays when a new build removes the installer: the user reads why.
  if (!props.state.next && !open) {
    return null
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{props.children}</PopoverTrigger>
      <PopoverContent
        tone="panel"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        aria-labelledby={titleId}
        className="kin-update-pop"
      >
        <Panel state={props.state} titleId={titleId} onLater={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
