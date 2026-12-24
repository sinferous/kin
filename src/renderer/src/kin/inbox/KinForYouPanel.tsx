// Kin inbox: the panel "For you". Everything that waits for the user, in one place.
import '../kin-inbox.css'
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useKinNow } from '../use-kin-now'
import { KinInboxRowView } from './KinInboxRow'
import { useKinInboxStore, type KinInboxTab } from './kin-inbox-store'

export function KinForYouPanel(): React.JSX.Element | null {
  const open = useKinInboxStore((s) => s.open)
  return open ? <OpenPanel /> : null
}

function OpenPanel(): React.JSX.Element {
  const tab = useKinInboxStore((s) => s.tab)
  const rows = useKinInboxStore((s) => s.rows)
  const close = useKinInboxStore((s) => s.close)
  const setTab = useKinInboxStore((s) => s.setTab)
  const now = useKinNow(30_000)
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const before = document.activeElement
    panelRef.current?.focus()
    return () => {
      if (before instanceof HTMLElement && before.isConnected) {
        before.focus()
      }
    }
  }, [])
  // A button that leaves with its row takes the focus with it. Without this, Esc does nothing then.
  useEffect(() => {
    if (document.activeElement === document.body) {
      panelRef.current?.focus()
    }
  }, [rows])
  const tabs: { id: KinInboxTab; label: string; count: number }[] = [
    { id: 'waiting', label: 'Waiting', count: rows.length },
    { id: 'review', label: 'Review', count: 0 }
  ]
  return (
    <aside
      ref={panelRef}
      className="kin-inbox"
      aria-label="For you"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.stopPropagation()
          close()
        }
      }}
    >
      <header className="kin-inbox-top">
        <div className="kin-seg" role="tablist" aria-label="For you">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={cn('kin-seg-btn', tab === t.id && 'is-on')}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.count > 0 ? <span className="kin-inbox-count tabular-nums">{t.count}</span> : null}
            </button>
          ))}
        </div>
        <button type="button" className="kin-icon-btn" aria-label="Close" onClick={close}>
          <X className="size-4" />
        </button>
      </header>
      {tab === 'waiting' ? (
        rows.length > 0 ? (
          <>
            <p className="kin-inbox-big">
              <b className="tabular-nums">{rows.length}</b>
              <span>{rows.length === 1 ? 'chat waits for you' : 'chats wait for you'}</span>
            </p>
            <ul className="kin-inbox-list">
              {rows.map((row) => (
                <KinInboxRowView key={row.id} row={row} now={now} />
              ))}
            </ul>
          </>
        ) : (
          <Empty title="Nobody waits for you" text="Questions, plans and safety codes come here." />
        )
      ) : (
        <Empty title="Nothing to review" text="New designs and videos come here." />
      )}
    </aside>
  )
}

function Empty(props: { title: string; text: string }): React.JSX.Element {
  return (
    <div className="kin-inbox-empty">
      <p>{props.title}</p>
      <span>{props.text}</span>
    </div>
  )
}
