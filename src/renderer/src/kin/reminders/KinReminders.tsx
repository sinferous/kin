// Kin feature (b): reminders and deadlines in the Today column. The main process owns the list
// and shows the Windows notifications; this view lists, adds, edits, snoozes and completes.
import { useState } from 'react'
import { Check, Flag, MoreHorizontal, Plus, Repeat } from 'lucide-react'
import type { KinReminder } from '../../../../shared/kin/kin-reminder-types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { KinReminderForm } from './KinReminderForm'
import { addDays, atTime, formatClock, formatDay, startOfDay } from './kin-reminder-time'
import { changeKinReminder, useKinReminders } from './use-kin-reminders'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'

/** Rows shown before "Show all". */
const COLLAPSED_ROWS = 6

type Section = { label: string; rows: KinReminder[] }

function sections(reminders: readonly KinReminder[], now: number): Section[] {
  const tomorrow = addDays(startOfDay(now), 1)
  const open = reminders.filter((r) => r.doneAt === null).sort((a, b) => a.dueAt - b.dueAt)
  // Done today stays visible (struck through) so a mistaken tick can be undone.
  const doneToday = reminders
    .filter((r) => r.doneAt !== null && r.doneAt >= startOfDay(now))
    .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  // Later items group by day ("Tomorrow", "Wed", "12 Dec"), so each row can show its time.
  const laterByDay = new Map<string, KinReminder[]>()
  for (const r of open.filter((each) => each.dueAt >= tomorrow)) {
    const day = formatDay(r.dueAt, now)
    laterByDay.set(day, [...(laterByDay.get(day) ?? []), r])
  }
  return [
    { label: 'Late', rows: open.filter((r) => r.dueAt < now) },
    { label: 'Today', rows: open.filter((r) => r.dueAt >= now && r.dueAt < tomorrow) },
    ...[...laterByDay].map(([label, rows]) => ({ label, rows })),
    { label: 'Done today', rows: doneToday }
  ].filter((section) => section.rows.length > 0)
}

function ReminderRow({
  reminder,
  now,
  onEdit
}: {
  reminder: KinReminder
  now: number
  onEdit: () => void
}): React.JSX.Element {
  const done = reminder.doneAt !== null
  const late = !done && reminder.dueAt < now
  // Late items from an earlier day show the day; everything else shows the time (its section names the day).
  const when =
    late && startOfDay(reminder.dueAt) < startOfDay(now)
      ? formatDay(reminder.dueAt, now)
      : formatClock(reminder.dueAt)
  const snooze = (until: number): void =>
    changeKinReminder({ type: 'snooze', id: reminder.id, until })
  const later = Math.max(now, reminder.dueAt)
  return (
    <div className={cn('kin-rem', done && 'is-done', late && 'is-late')}>
      <button
        type="button"
        className="kin-rem-check"
        aria-label={done ? `Mark ${reminder.title} not done` : `Mark ${reminder.title} done`}
        onClick={() => changeKinReminder({ type: done ? 'undone' : 'done', id: reminder.id })}
      >
        {done ? <Check className="size-3" /> : null}
      </button>
      <span className="kin-rem-when tabular-nums" title={new Date(reminder.dueAt).toLocaleString()}>
        {when}
      </span>
      <span className="kin-rem-title" title={reminder.title}>
        {reminder.title}
      </span>
      {reminder.kind === 'deadline' ? (
        <Flag className="kin-rem-icon" aria-label="Deadline" />
      ) : null}
      {reminder.repeat !== 'none' ? <Repeat className="kin-rem-icon" aria-label="Repeats" /> : null}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="kin-rem-more"
            aria-label={`Options for ${reminder.title}`}
          >
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {!done ? (
            <>
              <DropdownMenuItem onSelect={() => snooze(later + 10 * 60 * 1000)}>
                Snooze 10 minutes
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => snooze(later + 60 * 60 * 1000)}>
                Snooze 1 hour
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => snooze(atTime(addDays(startOfDay(now), 1), 9))}>
                Tomorrow 9 AM
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => changeKinReminder({ type: 'delete', id: reminder.id })}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function KinReminders({ now }: { now: number }): React.JSX.Element {
  const reminders = useKinReminders()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const groups = sections(reminders, now)
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0)
  const folded = useKinFolded('reminders')
  let budget = showAll ? Number.POSITIVE_INFINITY : COLLAPSED_ROWS

  return (
    <section className="kin-block" aria-label="Reminders">
      <KinSectionHead id="reminders" label="Reminders">
        {!adding && !folded ? (
          <button
            type="button"
            className="kin-rem-add"
            onClick={() => {
              setEditingId(null)
              setAdding(true)
            }}
          >
            <Plus className="size-3.5" />
            Add
          </button>
        ) : null}
      </KinSectionHead>
      {folded ? null : (
        <>
          {adding ? (
            <KinReminderForm
              submitLabel="Add"
              onCancel={() => setAdding(false)}
              onSubmit={(input) => {
                changeKinReminder({ type: 'create', input })
                setAdding(false)
              }}
            />
          ) : null}
          {total === 0 && !adding ? <div className="kin-empty">Nothing due.</div> : null}
          {groups.map((group) => {
            if (budget <= 0) {
              return null
            }
            const rows = group.rows.slice(0, budget)
            budget -= rows.length
            return (
              <div key={group.label} className="kin-rem-group">
                {groups.length > 1 || group.label !== 'Today' ? (
                  <div className={cn('kin-rem-sub', group.label === 'Late' && 'is-late')}>
                    {group.label}
                  </div>
                ) : null}
                {rows.map((reminder) =>
                  editingId === reminder.id ? (
                    <KinReminderForm
                      key={reminder.id}
                      initial={reminder}
                      submitLabel="Save"
                      onCancel={() => setEditingId(null)}
                      onSubmit={(input) => {
                        changeKinReminder({ type: 'edit', id: reminder.id, input })
                        setEditingId(null)
                      }}
                    />
                  ) : (
                    <ReminderRow
                      key={reminder.id}
                      reminder={reminder}
                      now={now}
                      onEdit={() => {
                        setAdding(false)
                        setEditingId(reminder.id)
                      }}
                    />
                  )
                )}
              </div>
            )
          })}
          {total > COLLAPSED_ROWS ? (
            <button
              type="button"
              className="kin-rem-more-link"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show less' : `Show all ${total}`}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
