// Kin notch: starts the feed and feeds it agent status. Called once from register-kin-handlers.ts.
import { agentHookServer } from '../../agent-hooks/server/agent-hook-server'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { safelyRevealWindow } from '../../window/activation/focus-existing-window'
import { openKinMeeting } from '../calendar/kin-calendar-service'
import { showKinReminders } from '../reminders/kin-reminder-service'
import { KinNotchAgents } from './kin-notch-agents'
import { sendKinNotchAgent, startKinNotchFeed, type KinNotchOpen } from './kin-notch-feed'

function open(what: KinNotchOpen): void {
  if (what.what === 'reminders') {
    showKinReminders()
  } else if (what.what === 'meeting' && what.key) {
    openKinMeeting(what.key)
  } else {
    const window = getTrustedUIRendererWindow()
    if (window) {
      safelyRevealWindow(window)
    }
  }
}

export function startKinNotch(): void {
  startKinNotchFeed(open)
  const agents = new KinNotchAgents()
  agentHookServer.subscribeEnrichedStatus((event) => {
    if (
      event.isReplay ||
      event.restoredUnconfirmed ||
      event.programStatusOnly ||
      event.identityOnly ||
      event.providerSessionOnly
    ) {
      return
    }
    const next = agents.update(event.paneKey, event.payload.state, Date.now())
    if (next) {
      sendKinNotchAgent(next)
    }
  })
  agentHookServer.subscribeStatusDrop((paneKey) => {
    const next = agents.drop(paneKey, Date.now())
    if (next) {
      sendKinNotchAgent(next)
    }
  })
}
