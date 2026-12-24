// Kin night queue: starts a new chat with the task, behind what the user looks at.
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { getAgentCatalog } from '@/lib/agent-catalog/agent-catalog'
import { requestBackgroundTerminalWorktreeMount } from '@/components/terminal/workspace-mounting/background-terminal-worktree-mount'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import { settleAgentTabLaunch } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab-host-agents'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import {
  filterEnabledTuiAgents,
  isTuiAgentEnabled
} from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { KinNightTask } from '../../../../shared/kin/kin-night-queue'
import { kinWorkspaces } from '../desk/use-kin-desk-workspaces'

const NO_START = 'The chat did not start'

/** The agent that a new chat of the user gets. */
export function kinNightAgent(state: Pick<AppState, 'settings'>): TuiAgent | undefined {
  const { defaultTuiAgent: own, disabledTuiAgents: off } = state.settings ?? {}
  return own && own !== 'blank' && isTuiAgentEnabled(own, off)
    ? own
    : filterEnabledTuiAgents(
        getAgentCatalog().map((agent) => agent.id),
        off
      )[0]
}

function tabIds(workspace: string): string[] {
  return (useAppStore.getState().tabsByWorktree[workspace] ?? []).map((tab) => tab.id)
}

/** Where the new chat is, or why there is none. The user's settings and permissions stay as they are. */
export async function launchKinNightTask(
  task: KinNightTask
): Promise<{ place: string } | { why: string }> {
  const state = useAppStore.getState()
  const agent = kinNightAgent(state)
  const workspace = kinWorkspaces(state).find((w) => w.key === task.workspace)
  if (!workspace || !agent) {
    return { why: workspace ? 'No agent is switched on in Settings' : 'The workspace is gone' }
  }
  const before = tabIds(task.workspace)
  const result = launchAgentInNewTabWithOutcome(
    {
      agent,
      worktreeId: task.workspace,
      prompt: task.text,
      promptDelivery: 'submit-after-ready',
      activate: false,
      requestId: createNonSecureContextUuid()
    },
    false
  )
  if (result && 'refused' in result) {
    return { why: result.recovery ?? NO_START }
  }
  const settled = await settleAgentTabLaunch(result)
  if (settled.kind === 'structured' || settled.kind === 'visibility-unknown') {
    return { place: settled.sessionId }
  }
  if (settled.kind !== 'terminal') {
    return { why: NO_START }
  }
  const tabId =
    result?.surface.kind === 'local-terminal'
      ? result.surface.tabId
      : tabIds(task.workspace).find((id) => !before.includes(id))
  if (!tabId) {
    return { why: NO_START }
  }
  // A tab behind others has no terminal yet, and its agent starts only in one.
  requestBackgroundTerminalWorktreeMount({ worktreeId: task.workspace, tabIds: [tabId] })
  return { place: tabId }
}
