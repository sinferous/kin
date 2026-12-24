// Kin inbox: one waiting chat. Closed: who and what. Open: the whole message, then the buttons.
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, CornerDownLeft, X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import type { KinInboxRow } from '../../../../shared/kin/kin-inbox-rows'
import { KinAskCard } from './KinAskCard'
import { KIN_SEND_NOTES, openKinChat } from './kin-chat-send'
import { useKinInboxStore } from './kin-inbox-store'
import { answerKinRow } from './use-kin-inbox'

const KIND_LABEL = {
  ask: 'Question',
  code: 'Safety code',
  go: 'Plan',
  reply: 'Reply'
} satisfies Record<KinInboxRow['wait']['kind'], string>

function kindLabel(wait: KinInboxRow['wait']): string {
  return wait.kind === 'ask' && wait.permission ? 'Permission' : KIND_LABEL[wait.kind]
}

export function kinWaitedFor(since: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - since) / 60_000))
  if (minutes < 1) {
    return 'now'
  }
  if (minutes < 60) {
    return `${minutes} min`
  }
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`
}

export function KinInboxRowView(props: { row: KinInboxRow; now: number }): React.JSX.Element {
  const { row } = props
  const open = useKinInboxStore((s) => s.expanded === row.id)
  const expand = useKinInboxStore((s) => s.expand)
  const dismiss = useKinInboxStore((s) => s.dismiss)
  return (
    <li className={cn('kin-inbox-row', `is-${row.wait.kind}`, open && 'is-open')}>
      <div className="kin-inbox-head">
        <button
          type="button"
          className="kin-inbox-toggle"
          aria-expanded={open}
          onClick={() => expand(open ? null : row.id)}
        >
          <span className="kin-inbox-kind">{kindLabel(row.wait)}</span>
          <span className="kin-inbox-name">{row.name}</span>
          <span className="kin-inbox-time tabular-nums">{kinWaitedFor(row.since, props.now)}</span>
          <ChevronDown className="kin-inbox-chevron size-4" />
          {open ? null : <span className="kin-inbox-line">{row.line}</span>}
        </button>
        <button
          type="button"
          className="kin-icon-btn"
          aria-label="Put away"
          title="Put away without an answer"
          onClick={() => dismiss(row.id)}
        >
          <X className="size-4" />
        </button>
      </div>
      {open ? <KinInboxRowBody row={row} /> : null}
    </li>
  )
}

function KinInboxRowBody(props: { row: KinInboxRow }): React.JSX.Element {
  const { row } = props
  const { wait } = row
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState('')
  const messageRef = useRef<HTMLDivElement>(null)
  // The question is at the end of the message.
  useEffect(() => {
    messageRef.current?.scrollTo({ top: messageRef.current.scrollHeight })
  }, [])

  const send = async (answer: string): Promise<void> => {
    if (sending || !answer.trim()) {
      return
    }
    setSending(true)
    setNote('')
    const result = await answerKinRow(row, answer.trim())
    setSending(false)
    if (result === 'moved') {
      setNote('This chat moved on. Nothing was sent.')
    } else if (result !== 'sent') {
      setNote(KIN_SEND_NOTES[result])
    }
  }
  const ready = wait.kind === 'go' ? 'go' : wait.kind === 'code' ? wait.code : null

  return (
    <div className="kin-inbox-body">
      {row.message && wait.kind !== 'ask' ? (
        <div className="kin-inbox-message" ref={messageRef} tabIndex={0}>
          <CommentMarkdown content={row.message} variant="document" />
        </div>
      ) : null}
      {wait.kind === 'ask' ? (
        <KinAskCard paneKey={row.key} onDone={() => useKinInboxStore.getState().dismiss(row.id)} />
      ) : (
        <>
          <div className="kin-inbox-field">
            <textarea
              rows={2}
              value={text}
              disabled={sending}
              aria-label="Your answer"
              placeholder={wait.kind === 'go' ? 'Or say what to change' : 'Write an answer'}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send(text)
                }
              }}
            />
            <button
              type="button"
              className="kin-icon-btn"
              aria-label="Send your answer"
              disabled={sending || !text.trim()}
              onClick={() => void send(text)}
            >
              <CornerDownLeft className="size-4" />
            </button>
          </div>
          <div className="kin-inbox-actions">
            {ready ? (
              <button
                type="button"
                className="kin-btn is-main"
                disabled={sending}
                onClick={() => void send(ready)}
              >
                {wait.kind === 'go' ? 'Go' : `Send ${ready}`}
              </button>
            ) : null}
            <button
              type="button"
              className="kin-btn"
              onClick={() => {
                if (openKinChat(row.key)) {
                  useKinInboxStore.getState().close()
                } else {
                  setNote(KIN_SEND_NOTES.gone)
                }
              }}
            >
              Open the chat
            </button>
          </div>
        </>
      )}
      {note ? (
        <p className="kin-inbox-note is-warning" role="status">
          {note}
        </p>
      ) : null}
    </div>
  )
}
