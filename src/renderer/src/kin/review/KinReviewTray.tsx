// Kin review tray: the design large, Iris's verdict next to it, and the answer to the chat.
import '../kin-review.css'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import {
  kinFileName,
  kinReviewProblems,
  type KinReviewCheck
} from '../../../../shared/kin/kin-review'
import { findKinChatOfSession } from '../inbox/kin-chat-place'
import { openKinChat } from '../inbox/kin-chat-send'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { kinWaitedFor } from '../inbox/KinInboxRow'
import { kinChatNameOf } from '../inbox/use-kin-inbox'
import { kinKeyLabel } from '../voice/kin-key-label'
import { useKinVoiceStatus } from '../voice/kin-voice-status'
import { KinReviewMedia, KinReviewThumb } from './KinReviewMedia'
import {
  currentKinReview,
  currentKinReviewFile,
  hasKinCorrection,
  useKinReviewStore
} from './kin-review-store'

const NO_CORRECTIONS: Readonly<Record<string, string>> = {}

export function KinReviewTray(props: { now: number }): React.JSX.Element | null {
  const item = useKinReviewStore(currentKinReview)
  const file = useKinReviewStore(currentKinReviewFile)
  const showFile = useKinReviewStore((s) => s.showFile)
  const corrections = useKinReviewStore((s) =>
    item ? (s.corrections[item.id] ?? NO_CORRECTIONS) : NO_CORRECTIONS
  )
  if (!item || !file) {
    return null
  }
  return (
    <div className="kin-review">
      <div className="kin-review-left">
        <KinReviewMedia key={`${item.id}|${file}`} file={file} />
        {item.files.length > 1 ? (
          <div className="kin-review-thumbs">
            {item.files.map((f) => (
              <KinReviewThumb
                key={f}
                file={f}
                active={f === file}
                corrected={Boolean(corrections[f]?.trim())}
                onClick={() => showFile(f)}
              />
            ))}
          </div>
        ) : null}
      </div>
      <KinReviewSide item={item} file={file} text={corrections[file] ?? ''} now={props.now} />
    </div>
  )
}

function KinReviewSide(props: {
  item: KinReviewCheck
  file: string
  text: string
  now: number
}): React.JSX.Element {
  const { item, file, text } = props
  const chat = useAppStore((s) => findKinChatOfSession(s, item.session))
  const chatName = useAppStore((s) => (chat ? kinChatNameOf(s, chat) : null))
  const sending = useKinReviewStore((s) => s.sending)
  const note = useKinReviewStore((s) => s.note)
  const canFix = useKinReviewStore((s) => hasKinCorrection(s, item.id))
  const { approve, fix, putAway, correct } = useKinReviewStore.getState()
  return (
    <div className="kin-review-side">
      <h2>{kinFileName(file)}</h2>
      <p className="kin-review-from">
        <span>{chatName ?? 'The chat is closed'}</span>
        <time className="tabular-nums">{kinWaitedFor(item.at, props.now)}</time>
      </p>

      <KinReviewVerdict item={item} file={file} text={text} />

      <div className="kin-inbox-field">
        <textarea
          rows={3}
          value={text}
          disabled={sending || !chat}
          aria-label="Your correction"
          placeholder={chat ? 'What should change?' : 'The chat is closed'}
          onChange={(e) => correct(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void fix()
            }
          }}
        />
      </div>
      <div className="kin-inbox-actions">
        <button
          type="button"
          className={cn('kin-btn', !canFix && 'is-main')}
          disabled={sending || !chat}
          onClick={() => void approve()}
        >
          {item.files.length > 1 ? `Approve ${item.files.length} designs` : 'Approve'}
        </button>
        <button
          type="button"
          className={cn('kin-btn', canFix && 'is-main')}
          disabled={sending || !chat || !canFix}
          onClick={() => void fix()}
        >
          Fix
        </button>
      </div>
      <div className="kin-review-more">
        {chat ? (
          <button
            type="button"
            onClick={() => openKinChat(chat) && useKinInboxStore.getState().close()}
          >
            Open the chat
          </button>
        ) : null}
        <button
          type="button"
          title="Takes it off the list. The chat gets no answer."
          onClick={putAway}
        >
          Put away
        </button>
      </div>
      {note ? (
        <p className="kin-inbox-note is-warning" role="status">
          {note}
        </p>
      ) : null}
      {chat ? <KinReviewVoiceHint /> : null}
    </div>
  )
}

/** Only the problems of the design on the screen. The others have their name as a link. */
function KinReviewVerdict(props: {
  item: KinReviewCheck
  file: string
  text: string
}): React.JSX.Element {
  const { item, file, text } = props
  const { correct, showFile } = useKinReviewStore.getState()
  const problems = kinReviewProblems(item)
  const own = problems.filter((p) => p.file === file || p.file === null)
  const others = item.files.filter((f) => f !== file && problems.some((p) => p.file === f))
  // A verdict without a readable line still is no pass.
  const open = own.length > 0 || (item.verdict === 'FIX' && problems.length === 0)
  return (
    <div className={cn('kin-review-verdict', open ? 'is-open' : 'is-pass')}>
      <p>{open ? 'Iris still sees problems' : 'Iris found no problems'}</p>
      {own.length > 0 ? (
        <ol>
          {own.map((problem) => (
            <li key={problem.text}>
              <button
                type="button"
                title="Add to your correction"
                onClick={() =>
                  correct(text.trim() ? `${text.trimEnd()}\n${problem.text}` : problem.text)
                }
              >
                {problem.text}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {others.length > 0 ? (
        <div className="kin-review-others">
          <span>More problems in</span>
          {others.map((f) => (
            <button key={f} type="button" onClick={() => showFile(f)}>
              {kinFileName(f)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function KinReviewVoiceHint(): React.JSX.Element | null {
  const voiceOn = useAppStore((s) => s.settings?.voice?.enabled === true)
  const key = useKinVoiceStatus((s) => (s.status?.keyReady ? s.status.settings.key : ''))
  return voiceOn && key ? (
    <p className="kin-inbox-note">
      Or press {kinKeyLabel(key)} and say “approve”, “next”, or “fix” with the change.
    </p>
  ) : null
}

/** In the top row of the panel: the cards of Kin at the bottom right would cover it below. */
export function KinReviewNav(): React.JSX.Element | null {
  const count = useKinReviewStore((s) => s.items.length)
  const next = useKinReviewStore((s) => s.next)
  return count > 1 ? (
    <div className="kin-review-nav">
      <span className="tabular-nums">{count - 1} more</span>
      <button type="button" className="kin-btn" onClick={next}>
        Next
        <ChevronRight className="size-4" />
      </button>
    </div>
  ) : null
}
