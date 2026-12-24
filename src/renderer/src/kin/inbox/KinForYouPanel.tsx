// Kin inbox: the panel "For you". Everything that waits for the user, in one place.
import '../kin-inbox.css'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useKinNow } from '../use-kin-now'
import { KinNightTray } from '../night/KinNightTray'
import { useKinNightStore } from '../night/kin-night-store'
import { KinReviewNav, KinReviewTray } from '../review/KinReviewTray'
import { useKinReviewStore } from '../review/kin-review-store'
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
  const reviews = useKinReviewStore((s) => s.items)
  const tonight = useKinNightStore(
    (s) => s.night.tasks.filter((t) => t.state === 'queued' || t.state === 'running').length
  )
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
  const wide = tab === 'review' && reviews.length > 0
  // Pop-up cards go beside the panel (kin-inbox.css).
  useLayoutEffect(() => {
    document.body.dataset.kinPanel = wide ? 'wide' : 'list'
    return () => {
      delete document.body.dataset.kinPanel
    }
  }, [wide])
  // A button that leaves with its row takes the focus with it. Without this, Esc does nothing then.
  useEffect(() => {
    if (document.activeElement === document.body) {
      panelRef.current?.focus()
    }
  }, [rows, reviews])
  const tabs: { id: KinInboxTab; label: string; count: number }[] = [
    { id: 'waiting', label: 'Waiting', count: rows.length },
    { id: 'review', label: 'Review', count: reviews.length },
    { id: 'night', label: 'Tonight', count: tonight }
  ]
  return (
    <aside
      ref={panelRef}
      className={cn('kin-inbox', wide && 'is-review')}
      aria-label="For you"
      data-orca-scrollbars="sleek"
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
              {t.count > 0 ? (
                <span
                  className={cn('kin-inbox-count tabular-nums', t.id === 'night' && 'is-quiet')}
                >
                  {t.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {tab === 'review' ? <KinReviewNav /> : null}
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
      ) : tab === 'night' ? (
        <KinNightTray now={now} />
      ) : reviews.length > 0 ? (
        <KinReviewTray now={now} />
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
