// Kin feature (a): the Pane button beside the chat input. Opens a pane next to this chat,
// splits it, and lists the open panes to jump to or close.
import { useRef, useState } from 'react'
import {
  Columns2,
  FilePlus,
  Globe,
  LayoutPanelLeft,
  PanelBottom,
  PanelRight,
  TerminalSquare,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { TabSplitDirection } from '@/store/slices/tabs/tabs-slice-contract'
import { cn } from '@/lib/class-names'
import {
  closeKinPane,
  closeOtherKinPanes,
  focusKinPane,
  listKinPanes,
  openKinBrowserBeside,
  openKinMarkdownBeside,
  openKinPickerBeside,
  openKinTerminalBeside,
  resolveKinPaneScope,
  type KinPaneScope,
  type KinPaneSummary
} from './kin-pane-actions'

type OpenKind = {
  id: string
  label: string
  icon: typeof TerminalSquare
  run: (scope: KinPaneScope, direction: TabSplitDirection) => void
}

const OPEN_KINDS: OpenKind[] = [
  { id: 'terminal', label: 'Terminal', icon: TerminalSquare, run: openKinTerminalBeside },
  { id: 'browser', label: 'Browser', icon: Globe, run: openKinBrowserBeside },
  { id: 'markdown', label: 'Markdown note', icon: FilePlus, run: openKinMarkdownBeside }
]

export function KinPaneButton({ disabled }: { disabled?: boolean }): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [scope, setScope] = useState<KinPaneScope | null>(null)
  const [panes, setPanes] = useState<KinPaneSummary[]>([])

  const onOpenChange = (open: boolean): void => {
    if (!open) {
      return
    }
    // Read fresh each time the menu opens: panes change outside this button.
    const next = resolveKinPaneScope(buttonRef.current)
    setScope(next)
    setPanes(next ? listKinPanes(next) : [])
  }

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              ref={buttonRef}
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label="Pane"
              className="h-7 gap-1.5 px-2 text-[12px] pointer-coarse:h-11"
            >
              <Columns2 className="size-4" />
              Pane
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          Open a pane beside this chat
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent side="top" align="start" className="w-60">
        {scope ? (
          <>
            <DropdownMenuLabel className="text-[12px] font-normal text-muted-foreground">
              Open on the right
            </DropdownMenuLabel>
            {OPEN_KINDS.map((kind) => (
              <DropdownMenuItem key={kind.id} onSelect={() => kind.run(scope, 'right')}>
                <kind.icon className="size-4" />
                {kind.label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <PanelBottom className="size-4" />
                Open below
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {OPEN_KINDS.map((kind) => (
                  <DropdownMenuItem key={kind.id} onSelect={() => kind.run(scope, 'down')}>
                    <kind.icon className="size-4" />
                    {kind.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem onSelect={() => openKinPickerBeside(scope, 'right')}>
              <PanelRight className="size-4" />
              Split right and choose
            </DropdownMenuItem>
            {panes.length > 1 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[12px] font-normal text-muted-foreground">
                  Open panes · {panes.length}
                </DropdownMenuLabel>
                {panes.map((pane) => (
                  <DropdownMenuItem
                    key={pane.groupId}
                    onSelect={() => focusKinPane(scope, pane.groupId)}
                    className="group/kin-pane"
                  >
                    <LayoutPanelLeft className={cn('size-4', pane.isFocused && 'text-primary')} />
                    <span className="min-w-0 flex-1 truncate">
                      {pane.isOwn ? 'This chat' : pane.label}
                    </span>
                    {pane.tabCount > 1 ? (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {pane.tabCount} tabs
                      </span>
                    ) : null}
                    {pane.isOwn ? null : (
                      <button
                        type="button"
                        aria-label={`Close ${pane.label}`}
                        className="kin-pane-close"
                        // The menu item selects on pointer up; keep both events on the X.
                        onPointerDown={(event) => event.stopPropagation()}
                        onPointerUp={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          closeKinPane(scope, pane.groupId)
                          setPanes(listKinPanes(scope))
                        }}
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem onSelect={() => closeOtherKinPanes(scope)}>
                  <X className="size-4" />
                  Close other panes
                </DropdownMenuItem>
              </>
            ) : null}
          </>
        ) : (
          <DropdownMenuLabel className="text-[12px] font-normal text-muted-foreground">
            Open a workspace first
          </DropdownMenuLabel>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
