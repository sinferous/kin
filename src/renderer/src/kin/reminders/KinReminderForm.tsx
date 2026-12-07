// Kin reminders: the add and edit form in the Today column.
import { useEffect, useRef, useState } from 'react'
import type {
  KinReminderInput,
  KinReminderKind,
  KinReminderRepeat
} from '../../../../shared/kin/kin-reminder-types'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { fromInputs, quickTimes, toDateInput, toTimeInput } from './kin-reminder-time'

const REPEATS: { value: KinReminderRepeat; label: string }[] = [
  { value: 'none', label: 'Once' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Every week' }
]

type Props = {
  initial?: KinReminderInput
  submitLabel: string
  onSubmit: (input: KinReminderInput) => void
  onCancel: () => void
}

export function KinReminderForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel
}: Props): React.JSX.Element {
  const [now] = useState(() => Date.now())
  const quick = quickTimes(now)
  const start = initial?.dueAt ?? quick[0].at
  const [title, setTitle] = useState(initial?.title ?? '')
  const [dateValue, setDateValue] = useState(toDateInput(start))
  const [timeValue, setTimeValue] = useState(toTimeInput(start))
  const [kind, setKind] = useState<KinReminderKind>(initial?.kind ?? 'reminder')
  const [repeat, setRepeat] = useState<KinReminderRepeat>(initial?.repeat ?? 'none')
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  const dueAt = fromInputs(dateValue, timeValue)
  const canSave = title.trim().length > 0 && dueAt !== null

  const submit = (): void => {
    if (canSave && dueAt !== null) {
      onSubmit({ title: title.trim(), dueAt, kind, repeat })
    }
  }

  const pick = (at: number): void => {
    setDateValue(toDateInput(at))
    setTimeValue(toTimeInput(at))
  }

  return (
    <form
      className="kin-rem-form"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onCancel()
        }
      }}
    >
      <input
        ref={titleRef}
        className="kin-rem-input"
        placeholder={kind === 'deadline' ? 'What is due' : 'Remind me to'}
        value={title}
        maxLength={300}
        onChange={(event) => setTitle(event.target.value)}
        aria-label="Title"
      />
      <div className="kin-seg" role="radiogroup" aria-label="Type">
        {(['reminder', 'deadline'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            className={cn('kin-seg-btn', kind === value && 'is-on')}
            onClick={() => setKind(value)}
          >
            {value === 'reminder' ? 'Reminder' : 'Deadline'}
          </button>
        ))}
      </div>
      <div className="kin-rem-datetime">
        <input
          type="date"
          className="kin-rem-input"
          value={dateValue}
          onChange={(event) => setDateValue(event.target.value)}
          aria-label="Date"
        />
        <input
          type="time"
          className="kin-rem-input kin-rem-time"
          value={timeValue}
          onChange={(event) => setTimeValue(event.target.value)}
          aria-label="Time"
        />
      </div>
      <div className="kin-chips">
        {quick.map((option) => (
          <button
            key={option.label}
            type="button"
            className="kin-chip"
            onClick={() => pick(option.at)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <select
        className="kin-rem-input"
        value={repeat}
        onChange={(event) => setRepeat(event.target.value as KinReminderRepeat)}
        aria-label="Repeat"
      >
        {REPEATS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {kind === 'deadline' ? (
        <div className="kin-rem-hint">Alerts 1 day and 1 hour before, and when it is due.</div>
      ) : null}
      <div className="kin-rem-actions">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!canSave}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
