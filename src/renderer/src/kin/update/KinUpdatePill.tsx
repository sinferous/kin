// Kin update: the button in the top bar. It is there only when a newer build waits.
import { CircleArrowUp } from 'lucide-react'
import type { KinUpdateState } from '../../../../shared/kin/kin-update-types'
import { KinUpdatePopover } from './KinUpdatePanel'
import { useKinUpdate } from './use-kin-update'

function label(state: KinUpdateState): string {
  if (state.step === 'checking') {
    return `Checking ${state.percent}%`
  }
  return state.step === 'ready' ? 'Restarting' : 'Update ready'
}

export function KinUpdatePill(): React.JSX.Element | null {
  const state = useKinUpdate()
  return state ? (
    <KinUpdatePopover state={state}>
      <button type="button" className="kin-update-pill">
        <CircleArrowUp className="size-4" />
        <span className="tabular-nums">{label(state)}</span>
      </button>
    </KinUpdatePopover>
  ) : null
}
