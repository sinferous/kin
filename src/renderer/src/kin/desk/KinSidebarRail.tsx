// Kin Desk: a 56 px rail of project icons while the sidebar is closed. A click opens the project's
// most recent workspace; the top button opens the sidebar again.
import { useMemo } from 'react'
import { PanelLeft } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { worktreeWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { kinRailProjects } from './kin-rail-projects'

export function KinSidebarRail(): React.JSX.Element | null {
  const { sidebarOpen, toggleSidebar, repos, worktreesByRepo, activeKey } = useAppStore(
    useShallow((s) => ({
      sidebarOpen: s.sidebarOpen,
      toggleSidebar: s.toggleSidebar,
      repos: s.repos,
      worktreesByRepo: s.worktreesByRepo,
      activeKey: s.activeWorkspaceKey ?? null
    }))
  )
  const projects = useMemo(
    () => kinRailProjects(repos ?? [], worktreesByRepo ?? {}),
    [repos, worktreesByRepo]
  )
  if (sidebarOpen) {
    return null
  }
  return (
    // Own provider: the hints work wherever the bar is drawn (tests, popouts).
    <TooltipProvider>
      <nav className="kin-rail" aria-label="Projects">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="kin-rail-btn"
              aria-label="Open sidebar"
              onClick={toggleSidebar}
            >
              <PanelLeft className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Open sidebar</TooltipContent>
        </Tooltip>
        <span className="kin-rail-gap" aria-hidden="true" />
        {projects.map((p) => {
          const on = p.worktreeIds.some((id) => worktreeWorkspaceKey(id) === activeKey)
          return (
            <Tooltip key={p.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={cn('kin-rail-icon', on && 'is-active')}
                  aria-label={p.name}
                  style={
                    {
                      '--kin-rail-color': p.color || 'var(--muted-foreground)'
                    } as React.CSSProperties
                  }
                  onClick={() => activateAndRevealWorkspace(p.openId)}
                >
                  {p.initials}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{p.name}</TooltipContent>
            </Tooltip>
          )
        })}
      </nav>
    </TooltipProvider>
  )
}
