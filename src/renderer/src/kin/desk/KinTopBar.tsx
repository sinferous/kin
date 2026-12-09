// Kin Desk: top bar with the wordmark, workspaces as tabs, search and page buttons.
import {
  BookOpen,
  CalendarClock,
  ListTodo,
  PanelRight,
  Plus,
  Search,
  Settings,
  Zap
} from 'lucide-react'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { KinMark } from '../KinMark'
import { useKinDeskStore } from './kin-desk-store'
import { useKinDeskWorkspaces } from './use-kin-desk-workspaces'
import { useKinReminders } from '../reminders/use-kin-reminders'
import { useKinNow } from '../use-kin-now'

function IconButton(props: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      className={cn('kin-icon-btn', props.active && 'is-active')}
    >
      {props.children}
    </button>
  )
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
  const now = useKinNow(30_000)
  const lateCount = reminders.filter((r) => r.doneAt === null && r.dueAt < now).length

  return (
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
      <nav className="kin-tabs" aria-label="Workspaces">
        {tabs.map((tab) => {
          const on = activeView === 'terminal' && tab.matchKey === activeKey
          return (
            <button
              key={tab.key}
              type="button"
              className={cn('kin-tab', on && 'is-active')}
              onClick={() => activateAndRevealWorkspace(tab.key)}
              title={tab.label}
            >
              <span className={cn('kin-dot', on && 'is-on', tab.unread && 'is-unread')} />
              <span className="truncate">{tab.label}</span>
            </button>
          )
        })}
        <button
          type="button"
          className="kin-tab kin-tab-add"
          aria-label="New workspace"
          title="New workspace"
          onClick={() => openModal('new-workspace-composer')}
        >
          <Plus className="size-4" />
        </button>
      </nav>
      <div className="kin-topbar-right">
        <button type="button" className="kin-search" onClick={() => openModal('worktree-palette')}>
          <Search className="size-4" />
          <span>Search</span>
          <kbd>Ctrl J</kbd>
        </button>
        <IconButton label="Tasks" active={activeView === 'tasks'} onClick={() => openTaskPage()}>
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
        <IconButton label="Today" active={todayOpen} onClick={() => setTodayOpen(!todayOpen)}>
          {todayOpen ? <PanelRight className="size-4" /> : <CalendarClock className="size-4" />}
          {!todayOpen && lateCount > 0 ? (
            <span className="kin-badge tabular-nums" aria-label={`${lateCount} late`}>
              {lateCount}
            </span>
          ) : null}
        </IconButton>
        <IconButton
          label="Settings"
          active={activeView === 'settings'}
          onClick={() => openSettingsPage()}
        >
          <Settings className="size-4" />
        </IconButton>
      </div>
    </header>
  )
}
