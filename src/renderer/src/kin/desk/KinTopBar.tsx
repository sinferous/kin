// Kin Desk: top bar with the wordmark, workspaces in a pill track, search and page buttons.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BookOpen,
  CalendarClock,
  Headphones,
  Inbox,
  ListTodo,
  PanelRight,
  Plus,
  Search,
  Settings,
  Square,
  Volume2,
  VolumeX,
  Zap
} from 'lucide-react'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { KinMark } from '../KinMark'
import { useKinDeskStore } from './kin-desk-store'
import { useKinDeskWorkspaces } from './use-kin-desk-workspaces'
import { useKinShortcutLabel } from './kin-shortcut-label'
import { useKinReminders } from '../reminders/use-kin-reminders'
import { useKinNow } from '../use-kin-now'
import { useKinVoice } from '../voice/use-kin-voice'
import {
  readLastKinAnswer,
  toggleKinMute,
  useKinTalk,
  useKinTalkState
} from '../voice/use-kin-talk'
import { useKinVoiceStatus } from '../voice/kin-voice-status'
import { kinKeyLabel } from '../voice/kin-key-label'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { useKinInboxWatch } from '../inbox/use-kin-inbox'
import { useKinReviewStore } from '../review/kin-review-store'
import { useKinReviewWatch } from '../review/use-kin-review'
import { useKinNightWatch } from '../night/use-kin-night'
import { useKinAwayStore, useKinAwayWatch } from '../morning/kin-away-store'
import { KinUpdatePill } from '../update/KinUpdatePill'

/** A hover hint: the name, and the shortcut when one is set. */
function KinHint(props: {
  label: string
  shortcut?: string
  children: React.ReactElement
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{props.children}</TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6} className="kin-hint">
        <span>{props.label}</span>
        {props.shortcut ? <kbd>{props.shortcut}</kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}

function IconButton(props: {
  label: string
  shortcut?: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <KinHint label={props.label} shortcut={props.shortcut}>
      <button
        type="button"
        aria-label={props.label}
        onClick={props.onClick}
        className={cn('kin-icon-btn', props.active && 'is-active')}
      >
        {props.children}
      </button>
    </KinHint>
  )
}

/** Where the active pill sits inside the track, measured from the active tab. */
function useActivePill(
  trackRef: React.RefObject<HTMLElement | null>,
  activeIndex: number,
  depsKey: string
): { left: number; width: number } | null {
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const track = trackRef.current
    const tab =
      activeIndex >= 0 ? track?.querySelectorAll<HTMLElement>('.kin-tab')[activeIndex] : null
    setPill(tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : null)
  }, [trackRef, activeIndex, depsKey])
  return pill
}

export function KinTopBar(): React.JSX.Element {
  const { tabs, activeKey } = useKinDeskWorkspaces()
  const activeView = useAppStore((s) => s.activeView)
  const openModal = useAppStore((s) => s.openModal)
  const openTaskPage = useAppStore((s) => s.openTaskPage)
  const openAutomationsPage = useAppStore((s) => s.openAutomationsPage)
  const openSkillsPage = useAppStore((s) => s.openSkillsPage)
  const openSettingsPage = useAppStore((s) => s.openSettingsPage)
  const todayOpen = useKinDeskStore((s) => s.todayOpen)
  const setTodayOpen = useKinDeskStore((s) => s.setTodayOpen)
  // Also connects reminders at startup, so a notification click can open the Today column.
  const reminders = useKinReminders()
  useKinVoice()
  useKinTalk()
  useKinInboxWatch()
  useKinReviewWatch()
  useKinNightWatch()
  useKinAwayWatch()
  const newCard = useKinAwayStore((s) => s.away !== null)
  const inboxOpen = useKinInboxStore((s) => s.open)
  const questions = useKinInboxStore((s) => s.rows.length)
  const reviews = useKinReviewStore((s) => s.items.length)
  const waiting = questions + reviews
  const reading = useKinTalkState((s) => s.reading)
  const voice = useKinVoiceStatus((s) => s.status)
  const muted = voice?.settings.muted ?? false
  const now = useKinNow(30_000)
  const lateCount = reminders.filter((r) => r.doneAt === null && r.dueAt < now).length
  const searchKeys = useKinShortcutLabel('worktree.palette')
  const settingsKeys = useKinShortcutLabel('app.settings')
  const tasksKeys = useKinShortcutLabel('view.tasks')
  const newKeys = useKinShortcutLabel('workspace.create')

  const activeIndex =
    activeView === 'terminal' ? tabs.findIndex((tab) => tab.matchKey === activeKey) : -1
  const activeTab = activeIndex >= 0 ? tabs[activeIndex] : undefined
  const trackRef = useRef<HTMLElement>(null)
  const pill = useActivePill(
    trackRef,
    activeIndex,
    tabs.map((t) => `${t.key}:${t.label}:${t.tabCount}`).join('|')
  )
  // The active project's colour tints the pill dot and the sidebar edge (see kin-theme.css).
  // Set on the root, because the sidebar is not inside the top bar.
  const accent = activeTab?.color ?? ''
  useEffect(() => {
    const root = document.documentElement.style
    if (accent) {
      root.setProperty('--kin-ws-color', accent)
    } else {
      root.removeProperty('--kin-ws-color')
    }
  }, [accent])

  return (
    // Own provider: the hints work wherever the bar is drawn (tests, popouts).
    <TooltipProvider>
      <header className="kin-topbar" data-kin-topbar="" data-kin-mac={isMac ? '' : undefined}>
        <button
          type="button"
          className="kin-brand"
          aria-label="Application menu"
          title="Menu"
          onClick={() => window.api.ui.popupMenu()}
        >
          <KinMark variant="lockup" className="h-[20px] w-auto" />
        </button>
        <nav className="kin-tabs" aria-label="Workspaces" ref={trackRef}>
          {pill ? (
            <span
              className="kin-tab-pill"
              aria-hidden="true"
              style={{ transform: `translateX(${pill.left}px)`, width: pill.width }}
            />
          ) : null}
          {tabs.map((tab, i) => {
            const on = i === activeIndex
            return (
              <button
                key={tab.key}
                type="button"
                className={cn('kin-tab', on && 'is-active')}
                onClick={() => activateAndRevealWorkspace(tab.key)}
                title={tab.label}
                style={
                  tab.color ? ({ '--kin-tab-color': tab.color } as React.CSSProperties) : undefined
                }
              >
                <span className={cn('kin-dot', on && 'is-on', tab.unread && 'is-unread')} />
                <span className="truncate">{tab.label}</span>
                {on && tab.tabCount > 0 ? (
                  <span
                    className="kin-tab-count tabular-nums"
                    aria-label={`${tab.tabCount} open tabs`}
                  >
                    {tab.tabCount}
                  </span>
                ) : null}
              </button>
            )
          })}
          <KinHint label="New workspace" shortcut={newKeys}>
            <button
              type="button"
              className="kin-tab kin-tab-add"
              aria-label="New workspace"
              onClick={() => openModal('new-workspace-composer')}
            >
              <Plus className="size-4" />
            </button>
          </KinHint>
        </nav>
        <div className="kin-topbar-right">
          <KinUpdatePill />
          <button
            type="button"
            className="kin-search"
            onClick={() => openModal('worktree-palette')}
          >
            <Search className="size-4" />
            <span>Search</span>
            {searchKeys ? <kbd>{searchKeys}</kbd> : null}
          </button>
          <div className="kin-tools" role="group" aria-label="Pages">
            <IconButton
              label="For you"
              active={inboxOpen}
              onClick={() => {
                const inbox = useKinInboxStore.getState()
                if (inbox.open) {
                  inbox.close()
                } else {
                  inbox.show(questions === 0 && reviews > 0 ? 'review' : 'waiting')
                }
              }}
            >
              <Inbox className="size-4" />
              {waiting > 0 ? (
                <span className="kin-badge tabular-nums" aria-label={`${waiting} waiting`}>
                  {waiting}
                </span>
              ) : null}
            </IconButton>
            <IconButton
              label="Tasks"
              shortcut={tasksKeys}
              active={activeView === 'tasks'}
              onClick={() => openTaskPage()}
            >
              <ListTodo className="size-4" />
            </IconButton>
            <IconButton
              label="Automations"
              active={activeView === 'automations'}
              onClick={() => openAutomationsPage()}
            >
              <Zap className="size-4" />
            </IconButton>
            <IconButton
              label="Skills"
              active={activeView === 'skills'}
              onClick={() => openSkillsPage()}
            >
              <BookOpen className="size-4" />
            </IconButton>
            <IconButton
              label={reading ? 'Stop reading' : 'Read the last answer'}
              shortcut={voice?.readKeyReady ? kinKeyLabel(voice.settings.readKey) : undefined}
              active={reading}
              onClick={readLastKinAnswer}
            >
              {reading ? <Square className="size-4" /> : <Headphones className="size-4" />}
            </IconButton>
            <IconButton label={muted ? 'Let Kin speak' : 'Mute Kin'} onClick={toggleKinMute}>
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </IconButton>
            <IconButton label="Today" active={todayOpen} onClick={() => setTodayOpen(!todayOpen)}>
              {todayOpen ? <PanelRight className="size-4" /> : <CalendarClock className="size-4" />}
              {lateCount > 0 ? (
                <span className="kin-badge tabular-nums" aria-label={`${lateCount} late`}>
                  {lateCount}
                </span>
              ) : newCard && !todayOpen ? (
                <span className="kin-badge is-dot" aria-label="New card for you" />
              ) : null}
            </IconButton>
            <IconButton
              label="Settings"
              shortcut={settingsKeys}
              active={activeView === 'settings'}
              onClick={() => openSettingsPage()}
            >
              <Settings className="size-4" />
            </IconButton>
          </div>
        </div>
      </header>
    </TooltipProvider>
  )
}
