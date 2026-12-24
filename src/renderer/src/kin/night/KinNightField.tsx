// Kin night queue: writes one task, new or changed.
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'
import type { KinDeskTab } from '../desk/use-kin-desk-workspaces'

type Props = {
  workspaces: readonly KinDeskTab[]
  text?: string
  /** The workspace until the user picks one. */
  workspace: string
  submitLabel: string
  /** False when the task was not taken: the text stays in the field. */
  onSubmit: (text: string, workspace: string) => boolean
  /** Each change of the text, so that it is not lost when the field closes. */
  onText?: (text: string) => void
  onCancel?: () => void
}

export function KinNightField(props: Props): React.JSX.Element {
  const { workspaces, onCancel } = props
  const [text, setLocalText] = useState(props.text ?? '')
  const [picked, setPicked] = useState<string | null>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const editing = onCancel !== undefined
  useEffect(() => {
    if (editing) {
      fieldRef.current?.focus()
    }
  }, [editing])
  // The picked workspace can go away while the panel is open.
  const place = workspaces.find((w) => w.key === (picked ?? props.workspace)) ?? workspaces[0]
  const canSubmit = text.trim().length > 0 && place !== undefined

  const setText = (next: string): void => {
    setLocalText(next)
    props.onText?.(next)
  }
  const submit = (): void => {
    if (canSubmit && props.onSubmit(text, place.key)) {
      setText('')
      fieldRef.current?.focus()
    }
  }

  return (
    <form
      className="kin-night-field"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && onCancel) {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <textarea
        ref={fieldRef}
        rows={2}
        value={text}
        aria-label={editing ? 'Change the task' : 'New task'}
        placeholder="What should Kin do tonight?"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <div className="kin-night-field-foot">
        <label className="kin-night-place">
          <span
            className="kin-dot"
            style={place?.color ? { background: place.color } : undefined}
          />
          <select
            aria-label="Workspace"
            value={place?.key ?? ''}
            onChange={(e) => setPicked(e.target.value)}
          >
            {workspaces.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        {onCancel ? (
          <button type="button" className="kin-btn" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          className={cn('kin-btn', canSubmit && 'is-main')}
          disabled={!canSubmit}
        >
          {props.submitLabel}
        </button>
      </div>
    </form>
  )
}
